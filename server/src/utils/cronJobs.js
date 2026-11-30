import cron from 'node-cron';
import Appointment from '../modules/appointment/appointment.model.js';
import Slot from '../modules/doctor/slot.model.js';
import User from '../modules/user/user.model.js';
import DoctorProfile from '../modules/doctor/doctorProfile.model.js';
import { sendEmail } from './sendEmail.js';
import { appointmentReminderTemplate } from './emailTemplates.js';
import { generateSlotsForDate } from '../modules/doctor/slot.service.js';
import { emitSlotReleased } from '../socket/index.js';
import { releaseExpiredSlotHold } from '../modules/payment/slotReservation.js';

const sendAppointmentReminders = async () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  const dayAfter = new Date(tomorrow);
  dayAfter.setDate(dayAfter.getDate() + 1);

  const slots = await Slot.find({ date: { $gte: tomorrow, $lt: dayAfter }, status: 'booked' });
  const slotIds = slots.map((s) => s._id);

  const appointments = await Appointment.find({
    slotId: { $in: slotIds },
    status: 'confirmed',
    reminderSent: false,
  })
    .populate('patientId', 'name email')
    .populate('doctorId', 'name email')
    .populate('slotId', 'date startTime');

  for (const appt of appointments) {
    const dateStr = appt.slotId.date.toDateString();
    const time = appt.slotId.startTime;

    await Promise.allSettled([
      sendEmail({
        to: appt.patientId.email,
        ...appointmentReminderTemplate(appt.patientId.name, appt.doctorId.name, dateStr, time, appt.type),
      }),
      sendEmail({
        to: appt.doctorId.email,
        ...appointmentReminderTemplate(`Dr. ${appt.doctorId.name}`, appt.patientId.name, dateStr, time, appt.type),
      }),
    ]);

    appt.reminderSent = true;
    await appt.save();
  }
};

const generateNextDaySlots = async () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);

  const profiles = await DoctorProfile.find({ isVerified: true, isAcceptingPatients: true }).select('userId');

  for (const profile of profiles) {
    await generateSlotsForDate(profile.userId, tomorrow).catch(() => {});
  }
};

// Safety net for abandoned payment attempts (tab closed, browser crash, etc.) —
// the explicit release-hold call and the atomic steal-on-expiry in createOrder
// handle the common paths; this just reclaims slots nobody comes back for and
// notifies any live viewers so the slot reappears as available for them too.
const releaseExpiredHolds = async () => {
  const expired = await Slot.find({ status: 'held', holdExpiresAt: { $lt: new Date() } }).select('_id');

  for (const candidate of expired) {
    const slot = await releaseExpiredSlotHold(Slot, candidate._id);
    if (!slot) continue;

    const isoDate = slot.date.toISOString().split('T')[0];
    emitSlotReleased(slot.doctorId.toString(), isoDate, slot._id.toString());
  }
};

export const initCronJobs = () => {
  // Every day at 8am — send 24h reminders
  cron.schedule('0 8 * * *', sendAppointmentReminders);

  // Every day at midnight — pre-generate next day slots
  cron.schedule('0 0 * * *', generateNextDaySlots);

  // Every minute — reclaim expired slot holds
  cron.schedule('* * * * *', releaseExpiredHolds);
};
