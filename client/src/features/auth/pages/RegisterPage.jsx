
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { register as registerAction } from '../authSlice.js';
import { useAuth } from '../../../hooks/useAuth.js';
import Input from '../../../components/ui/Input.jsx';
import Button from '../../../components/ui/Button.jsx';
import { SPECIALIZATIONS } from '../../../lib/constants.js';

const baseSchema = z.object({
  name: z.string().min(2, 'Name too short'),
  email: z.string().email('Invalid email'),
  password: z.string()
    .min(8, 'Min 8 chars')
    .regex(/[A-Z]/, 'Need uppercase')
    .regex(/[0-9]/, 'Need number'),
  role: z.enum(['patient', 'doctor']),
  phone: z.string().optional(),
});

const doctorExtension = z.object({
  specialization: z.string().min(1, 'Required'),
  licenseNumber: z.string().min(1, 'Required'),
});

export default function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading } = useAuth();

  const [role, setRole] = useState('patient');

  const schema =
    role === 'doctor'
      ? baseSchema.merge(doctorExtension)
      : baseSchema;

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      role: 'patient',
    },
  });

  // Register role with React Hook Form
  const roleField = register('role');

  const handleRoleChange = (newRole) => {
    setRole(newRole);

    setValue('role', newRole, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  const onSubmit = async (data) => {
    const registrationData = {
      ...data,
      role: role,
    };

    console.log('Submitting registration:', {
      role: registrationData.role,
      email: registrationData.email,
    });

    const result = await dispatch(
      registerAction(registrationData)
    );

    if (registerAction.fulfilled.match(result)) {
      navigate('/login');
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      className="space-y-4"
    >
      {/* Role selector */}
      <div className="flex rounded-lg border border-gray-300 overflow-hidden">
        {['patient', 'doctor'].map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => handleRoleChange(r)}
            className={`flex-1 py-2 text-sm font-medium capitalize transition-colors ${
              role === r
                ? 'bg-primary text-white'
                : 'bg-white text-gray-700 hover:bg-gray-50'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      <input type="hidden" {...roleField} />

      {/* Basic details */}
      <Input
        label="Full Name"
        {...register('name')}
        error={errors.name?.message}
      />

      <Input
        label="Email"
        type="email"
        {...register('email')}
        error={errors.email?.message}
      />

      <Input
        label="Password"
        type="password"
        {...register('password')}
        error={errors.password?.message}
      />

      <Input
        label="Phone (optional)"
        type="tel"
        {...register('phone')}
      />

      {/* Doctor details */}
      {role === 'doctor' && (
        <>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">
              Specialization
            </label>

            <select
              {...register('specialization')}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
            >
              <option value="">Select specialization</option>

              {SPECIALIZATIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            {errors.specialization && (
              <p className="text-xs text-danger">
                {errors.specialization.message}
              </p>
            )}
          </div>

          <Input
            label="License Number"
            {...register('licenseNumber')}
            error={errors.licenseNumber?.message}
          />
        </>
      )}

      <Button
        type="submit"
        className="w-full"
        loading={loading}
      >
        Register as {role === 'doctor' ? 'Doctor' : 'Patient'}
      </Button>

      <div className="relative my-1">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200" />
        </div>

        <div className="relative flex justify-center text-xs text-gray-400">
          <span className="bg-white px-3">or</span>
        </div>
      </div>

      {/* Google registration only for patients */}
      {role === 'patient' && (
        <a
          href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`}
          className="flex items-center justify-center gap-3 w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
        >
          Continue with Google
        </a>
      )}

      {role === 'doctor' && (
        <p className="text-xs text-center text-gray-500">
          Doctor registration requires email and password.
        </p>
      )}

      <p className="text-center text-sm text-neutral">
        Already have an account?{' '}
        <Link
          to="/login"
          className="text-primary hover:underline font-medium"
        >
          Sign in
        </Link>
      </p>
    </form>
  );
}
