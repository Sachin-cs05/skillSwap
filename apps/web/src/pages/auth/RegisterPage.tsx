import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, GraduationCap, Mail, User } from 'lucide-react';
import { Alert, Button, Card, Checkbox, Input, PasswordInput } from '../../components/ui/index.js';
import { useAuth } from '../../context/AuthContext.js';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    college: '',
    degree: '',
    branch: '',
    semester: '',
    acceptedTerms: false,
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!form.fullName.trim() || !form.email.trim()) {
      setError('Please enter your full name and student email.');
      return;
    }

    if (form.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (!form.college.trim() || !form.degree.trim() || !form.branch.trim() || !form.semester.trim()) {
      setError('Please complete all academic details.');
      return;
    }

    if (!form.acceptedTerms) {
      setError('You must acknowledge the terms and student honor guidelines to register.');
      return;
    }

    setLoading(true);
    try {
      const result = await register({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        college: form.college.trim(),
        degree: form.degree.trim(),
        branch: form.branch.trim(),
        semester: form.semester.trim(),
        acceptedTerms: form.acceptedTerms,
      });

      if (result.success) {
        navigate('/dashboard');
      } else {
        setError(result.error || 'Failed to create student account.');
      }
    } catch {
      setError('Unable to reach the server. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-4 py-10 sm:py-12 bg-background">
      <div className="w-full max-w-xl space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl sm:text-[28px] font-bold text-foreground tracking-tight">
            Create Student Account
          </h1>
          <p className="text-sm text-foreground-secondary max-w-md mx-auto">
            Set up your academic identity to discover compatible study peers and shared workspaces.
          </p>
        </div>

        <Card className="p-6 sm:p-7 space-y-5">
          {error && (
            <Alert variant="error" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: Account Credentials */}
            <div className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                Account Information
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  name="fullName"
                  label="Full Name"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Priya Sharma"
                  value={form.fullName}
                  onChange={handleChange}
                  leftIcon={<User className="w-4 h-4" />}
                  required
                />

                <Input
                  name="email"
                  label="Student Email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@university.edu"
                  value={form.email}
                  onChange={handleChange}
                  leftIcon={<Mail className="w-4 h-4" />}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <PasswordInput
                  name="password"
                  label="Password"
                  autoComplete="new-password"
                  placeholder="Minimum 8 characters"
                  value={form.password}
                  onChange={handleChange}
                  helperText="Use at least 8 characters."
                  required
                />

                <PasswordInput
                  name="confirmPassword"
                  label="Confirm Password"
                  autoComplete="new-password"
                  placeholder="Re-enter password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            {/* Section 2: Academic Information */}
            <div className="pt-5 border-t border-border space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground-muted">
                Academic Information
              </h2>

              <Input
                name="college"
                label="College or University"
                type="text"
                placeholder="e.g. State University"
                value={form.college}
                onChange={handleChange}
                leftIcon={<GraduationCap className="w-4 h-4" />}
                required
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Input
                  name="degree"
                  label="Degree"
                  type="text"
                  placeholder="e.g. B.S. / B.Tech"
                  value={form.degree}
                  onChange={handleChange}
                  required
                />

                <Input
                  name="branch"
                  label="Branch / Department"
                  type="text"
                  placeholder="e.g. Computer Science"
                  value={form.branch}
                  onChange={handleChange}
                  required
                />

                <Input
                  name="semester"
                  label="Semester / Year"
                  type="text"
                  placeholder="e.g. 5th Sem"
                  value={form.semester}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="pt-2">
              <Checkbox
                name="acceptedTerms"
                checked={form.acceptedTerms}
                onChange={handleChange}
                label="I agree to treat fellow learners with academic integrity and follow SkillSwap terms."
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              size="lg"
              className="w-full"
              isLoading={loading}
              rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
            >
              Create Student Account
            </Button>
          </form>

          <div className="pt-4 border-t border-border text-center text-xs sm:text-sm text-foreground-secondary">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-primary hover:text-primary-hover hover:underline">
              Sign in
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
};
