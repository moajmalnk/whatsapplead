'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/context/AuthContext';
import { register as registerUser } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Eye, EyeOff } from 'lucide-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Loader2 } from 'lucide-react';

const registerSchema = z.object({
  whatsapp_number: z.string().min(10, 'Please enter a valid WhatsApp number'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  confirmPassword: z.string().min(6, 'Password must be at least 6 characters'),
  full_name:z.string().min(6,'Please enter your full name'),
  role: z.enum(['owner', 'collaborator'], {
    required_error: 'Please select a role',
  }),
  owner_whats_app_number: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.password !== data.confirmPassword) {
    ctx.addIssue({
      path: ['confirmPassword'],
      message: 'Passwords do not match',
      code: z.ZodIssueCode.custom,
    });
  }

  if (
    data.role === 'collaborator' &&
    (!data.owner_whats_app_number || data.owner_whats_app_number.trim() === '')
  ) {
    ctx.addIssue({
      path: ['owner_whats_app_number'],
      message: 'Owner WhatsApp number is required for collaborators',
      code: z.ZodIssueCode.custom,
    });
  }
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export default function RegisterForm() {
  const { login } = useAuth();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      whatsapp_number: '',
      password: '',
      confirmPassword: '',
      full_name: '',
      role: 'owner',
      owner_whats_app_number: '',
    },
  });

  const selectedRole = watch('role');

  const onSubmit = async (data: RegisterFormValues) => {
    console.log("Submitting:", data);
    setIsLoading(true);

    try {
      const result = await registerUser(
        data.whatsapp_number,
        data.full_name,
        data.role,
        data.password,
        data.owner_whats_app_number
      );
      login(result.access_token);
      toast({
        title: 'Registration successful',
        description: 'Your account has been created!',
      });
    } catch (error) {
      console.error('Registration error:', error);
      toast({
        variant: 'destructive',
        title: 'Registration failed',
        description: error instanceof Error ? error.message : 'An unknown error occurred',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRoleChange = (value: string) => {
    if (value === 'owner' || value === 'collaborator') {
      setValue('role', value);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-bold">Create an account</h1>
        <p className="text-gray-500">Enter your information to create an account</p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="whatsapp_number">WhatsApp Number</Label>
          <Input
            id="whatsapp_number"
            placeholder="Enter your WhatsApp number"
            type="text"
            disabled={isLoading}
            {...register('whatsapp_number')}
          />
          {errors.whatsapp_number && (
            <p className="text-sm text-red-500">{errors.whatsapp_number.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="full_name"> Full Name</Label>
          <Input
            id="full_name"
            placeholder="Enter your Full Name"
            type="text"
            disabled={isLoading}
            {...register('full_name')}
          />
          {errors.whatsapp_number && (
            <p className="text-sm text-red-500">{errors.whatsapp_number.message}</p>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="role">Role</Label>
          <Select
            onValueChange={handleRoleChange}
            defaultValue="owner"
            disabled={isLoading}
          >
            <SelectTrigger id="role">
              <SelectValue placeholder="Select role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="owner">Owner</SelectItem>
              <SelectItem value="collaborator">Collaborator</SelectItem>
            </SelectContent>
          </Select>
          {errors.role && (
            <p className="text-sm text-red-500">{errors.role.message}</p>
          )}
        </div>

        <div className="space-y-2 relative">
  <Label htmlFor="password">Password</Label>
  <Input
    id="password"
    type={showPassword ? 'text' : 'password'}
    autoComplete="new-password"
    disabled={isLoading}
    {...register('password')}
    className="pr-10"
  />
  <button
    type="button"
    onClick={() => setShowPassword((prev) => !prev)}
    className="absolute right-2 top-9 text-gray-500 hover:text-gray-700"
    tabIndex={-1}
  >
    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
  </button>
  {errors.password && (
    <p className="text-sm text-red-500">{errors.password.message}</p>
  )}
</div>

<div className="space-y-2 relative">
  <Label htmlFor="confirmPassword">Confirm Password</Label>
  <Input
    id="confirmPassword"
    type={showConfirmPassword ? 'text' : 'password'}
    autoComplete="new-password"
    disabled={isLoading}
    {...register('confirmPassword')}
    className="pr-10"
  />
  <button
    type="button"
    onClick={() => setShowConfirmPassword((prev) => !prev)}
    className="absolute right-2 top-9 text-gray-500 hover:text-gray-700"
    tabIndex={-1}
  >
    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
  </button>
  {errors.confirmPassword && (
    <p className="text-sm text-red-500">{errors.confirmPassword.message}</p>
  )}
</div>

        {selectedRole === 'collaborator' && (
          <div className="space-y-2">
            <Label htmlFor="owner_whats_app_number">Owner WhatsApp Number</Label>
            <Input
              id="owner_whats_app_number"
              placeholder="Owner's WhatsApp number"
              type="text"
              disabled={isLoading}
              {...register('owner_whats_app_number')}
            />
            {errors.owner_whats_app_number && (
              <p className="text-sm text-red-500">
                {errors.owner_whats_app_number.message}
              </p>
            )}
          </div>
        )}

        <Button
          type="submit"
          className="w-full bg-[#25D366] hover:bg-[#128C7E]"
          disabled={isLoading}
        >
          {isLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creating account...
            </>
          ) : (
            'Register'
          )}
        </Button>
      </form>
    </div>
  );
}
