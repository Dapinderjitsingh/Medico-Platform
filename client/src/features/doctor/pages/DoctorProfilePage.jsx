
import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import axiosInstance from '../../../lib/axios.js';
import toast from 'react-hot-toast';
import Input from '../../../components/ui/Input.jsx';
import Button from '../../../components/ui/Button.jsx';
import Avatar from '../../../components/ui/Avatar.jsx';
import Spinner from '../../../components/ui/Spinner.jsx';
import { useAuth } from '../../../hooks/useAuth.js';
import { FiUpload, FiVideo, FiMapPin } from 'react-icons/fi';

const schema = z.object({
  bio: z.string().max(500).optional(),
  experience: z.number().min(0).optional(),
  consultationFee: z.number().min(0).optional(),
  languages: z.string().optional(),
  hospitalName: z.string().optional(),
  hospitalAddress: z.string().optional(),
});

export default function DoctorProfilePage() {
  const { user } = useAuth();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [appointmentTypes, setAppointmentTypes] = useState(['in-person']);
  const [savingTypes, setSavingTypes] = useState(false);

  const licenseRef = useRef();

  const {
    register,
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
  });

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const { data } = await axiosInstance.get('/doctors/me/profile');

        const doctor = data.data;

        setProfile(doctor);
        setAppointmentTypes(
          doctor.appointmentType?.length
            ? doctor.appointmentType
            : ['in-person']
        );

        reset({
          bio: doctor.bio || '',
          experience: doctor.experience ?? 0,
          consultationFee: doctor.consultationFee ?? 0,
          languages: doctor.languages?.join(', ') || '',
          hospitalName: doctor.hospital?.name || '',
          hospitalAddress: doctor.hospital?.address || '',
        });
      } catch (error) {
        toast.error(
          error.response?.data?.message || 'Could not load doctor profile'
        );
      } finally {
        setLoading(false);
      }
    };

    loadProfile();
  }, [reset]);

  const onSave = async (data) => {
    try {
      const payload = {
        bio: data.bio,
        experience: Number(data.experience),
        consultationFee: Number(data.consultationFee),
        languages: data.languages
          ? data.languages.split(',').map((l) => l.trim()).filter(Boolean)
          : [],
        hospital: {
          name: data.hospitalName,
          address: data.hospitalAddress,
        },
      };

      const { data: res } = await axiosInstance.put(
        '/doctors/me/profile',
        payload
      );

      setProfile(res.data);
      toast.success('Profile updated successfully');
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'Could not update profile'
      );
    }
  };

  const toggleAppointmentType = (type) => {
    setAppointmentTypes((current) => {
      if (current.includes(type)) {
        if (current.length === 1) {
          toast.error('At least one consultation method must remain enabled');
          return current;
        }

        return current.filter((item) => item !== type);
      }

      return [...current, type];
    });
  };

  const saveAppointmentTypes = async () => {
    if (appointmentTypes.length === 0) {
      toast.error('Select at least one consultation method');
      return;
    }

    setSavingTypes(true);

    try {
      const { data } = await axiosInstance.put('/doctors/me/profile', {
        appointmentType: appointmentTypes,
      });

      setProfile(data.data);

      setAppointmentTypes(
        data.data.appointmentType || appointmentTypes
      );

      toast.success('Consultation preferences saved');
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
        'Could not save consultation preferences'
      );
    } finally {
      setSavingTypes(false);
    }
  };

  const uploadLicense = async (e) => {
    const file = e.target.files?.[0];

    if (!file) return;

    try {
      const fd = new FormData();
      fd.append('licenseDocument', file);

      const { data } = await axiosInstance.patch(
        '/doctors/me/profile/license',
        fd
      );

      setProfile(data.data);
      toast.success('License document updated');
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'License upload failed'
      );
    } finally {
      e.target.value = '';
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">
        Doctor Profile
      </h1>

      {!profile?.isVerified && (
        <div className="bg-warning/10 border border-warning/20 rounded-xl p-4 text-sm text-warning font-medium">
          Your profile is pending admin verification. Please ensure your
          professional credentials are accurate.
        </div>
      )}

      {/* Doctor information */}
      <div className="bg-white rounded-xl border border-border p-6 space-y-5">
        <div className="flex items-center gap-4">
          <Avatar
            src={user?.avatar?.url}
            name={user?.name}
            size="xl"
          />

          <div>
            <p className="font-bold text-lg text-gray-900">
              {user?.name}
            </p>
            <p className="text-sm text-primary">
              {profile?.specialization}
            </p>
            <p className="text-xs text-neutral">
              License: {profile?.licenseNumber}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSave)} className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700 block mb-1">
              Bio
            </label>

            <textarea
              {...register('bio')}
              rows={3}
              placeholder="Tell patients about yourself..."
              className="w-full rounded-lg border border-border px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Experience (years)"
              type="number"
              {...register('experience', { valueAsNumber: true })}
            />

            <Input
              label="Consultation Fee (₹)"
              type="number"
              {...register('consultationFee', { valueAsNumber: true })}
            />
          </div>

          <Input
            label="Languages (comma-separated)"
            placeholder="English, Hindi"
            {...register('languages')}
          />

          <Input
            label="Hospital Name"
            {...register('hospitalName')}
          />

          <Input
            label="Hospital Address"
            {...register('hospitalAddress')}
          />

          <Button type="submit" loading={isSubmitting}>
            Save Profile
          </Button>
        </form>
      </div>

      {/* Consultation preferences */}
      <div className="bg-white rounded-xl border border-border p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-gray-900">
            Consultation Preferences
          </h2>

          <p className="text-sm text-neutral mt-1">
            Choose which consultation methods patients can use to book
            appointments with you.
          </p>
        </div>

        <div className="space-y-3">
          <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border cursor-pointer hover:border-primary transition-colors">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-blue-50 flex items-center justify-center">
                <FiMapPin className="text-blue-600" size={20} />
              </div>

              <div>
                <p className="font-medium text-gray-900">
                  In-Person Consultation
                </p>
                <p className="text-xs text-neutral">
                  Patients visit your clinic or hospital
                </p>
              </div>
            </div>

            <input
              type="checkbox"
              checked={appointmentTypes.includes('in-person')}
              onChange={() => toggleAppointmentType('in-person')}
              className="h-5 w-5 accent-primary"
            />
          </label>

          <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-border cursor-pointer hover:border-primary transition-colors">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-green-50 flex items-center justify-center">
                <FiVideo className="text-green-600" size={20} />
              </div>

              <div>
                <p className="font-medium text-gray-900">
                  Video Consultation
                </p>
                <p className="text-xs text-neutral">
                  Consult patients through video calls
                </p>
              </div>
            </div>

            <input
              type="checkbox"
              checked={appointmentTypes.includes('video')}
              onChange={() => toggleAppointmentType('video')}
              className="h-5 w-5 accent-primary"
            />
          </label>
        </div>

        <Button
          type="button"
          onClick={saveAppointmentTypes}
          loading={savingTypes}
          className="w-full"
        >
          Save Consultation Preferences
        </Button>
      </div>

      {/* License document */}
      <div className="bg-white rounded-xl border border-border p-6">
        <h2 className="font-semibold text-gray-900 mb-3">
          License Document
        </h2>

        {profile?.licenseDocument?.url ? (
          <div className="flex items-center gap-4">
            <a
              href={profile.licenseDocument.url}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-primary hover:underline"
            >
              View current license
            </a>

            <Button
              variant="outline"
              size="sm"
              onClick={() => licenseRef.current?.click()}
            >
              <FiUpload size={14} /> Update
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            onClick={() => licenseRef.current?.click()}
          >
            <FiUpload size={14} /> Upload License
          </Button>
        )}

        <input
          ref={licenseRef}
          type="file"
          className="hidden"
          accept=".jpg,.jpeg,.png,.pdf"
          onChange={uploadLicense}
        />
      </div>
    </div>
  );
}
