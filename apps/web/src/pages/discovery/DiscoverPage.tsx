import React, { useState, useEffect, useCallback } from 'react';
import type { PartnerRecommendation, StudentSearchItem } from '@skillswap/shared';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Filter,
  GraduationCap,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import { StudentCard } from '../../components/discovery/StudentCard.js';
import { api } from '../../services/api.js';

export const DiscoverPage: React.FC = () => {
  const [viewMode, setViewMode] = useState<'recommended' | 'directory'>('recommended');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [collegeFilter, setCollegeFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [preferredMode, setPreferredMode] = useState('');

  const [page, setPage] = useState(1);
  const [limit] = useState(12);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  const [recommendations, setRecommendations] = useState<PartnerRecommendation[]>([]);
  const [directoryStudents, setDirectoryStudents] = useState<StudentSearchItem[]>([]);

  const fetchResults = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (viewMode === 'recommended') {
      const res = await api.discovery.getRecommendedPartners({
        q: searchQuery || undefined,
        skill: skillFilter || undefined,
        college: collegeFilter || undefined,
        branch: branchFilter || undefined,
        semester: semesterFilter || undefined,
        language: languageFilter || undefined,
        preferredMode: preferredMode || undefined,
        page,
        limit,
      });

      setLoading(false);
      if (res.error) {
        setError(res.error);
      } else if (res.data) {
        setRecommendations(Array.isArray(res.data.items) ? res.data.items : []);
        setTotalPages(res.data.totalPages || 1);
        setTotalItems(res.data.total || 0);
      }
    } else {
      const res = await api.students.search({
        q: searchQuery || undefined,
        college: collegeFilter || undefined,
        branch: branchFilter || undefined,
        semester: semesterFilter || undefined,
        teachingSkill: skillFilter || undefined,
        page,
        limit,
      });

      setLoading(false);
      if (res.error) {
        setError(res.error);
      } else if (res.data) {
        setDirectoryStudents(Array.isArray(res.data.items) ? res.data.items : []);
        setTotalPages(res.data.totalPages || 1);
        setTotalItems(res.data.total || 0);
      }
    }
  }, [
    viewMode,
    searchQuery,
    skillFilter,
    collegeFilter,
    branchFilter,
    semesterFilter,
    languageFilter,
    preferredMode,
    page,
    limit,
  ]);

  useEffect(() => {
    fetchResults();
  }, [fetchResults]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSkillFilter('');
    setCollegeFilter('');
    setBranchFilter('');
    setSemesterFilter('');
    setLanguageFilter('');
    setPreferredMode('');
    setPage(1);
  };

  const activeFilterCount = [
    searchQuery,
    skillFilter,
    collegeFilter,
    branchFilter,
    semesterFilter,
    languageFilter,
    preferredMode,
  ].filter(Boolean).length;

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Discover Learning Partners"
        description="Find fellow students by shared subjects, teaching skills, campus, or study preferences."
        actions={
          <Tabs
            activeTab={viewMode}
            onChange={(tab) => {
              setViewMode(tab as 'recommended' | 'directory');
              setPage(1);
            }}
            ariaLabel="Discovery mode"
            tabs={[
              { id: 'recommended', label: 'Recommended Matches', icon: <Sparkles className="w-3.5 h-3.5" /> },
              { id: 'directory', label: 'Student Directory', icon: <Users className="w-3.5 h-3.5" /> },
            ]}
          />
        }
      />

      {/* Search & Filters */}
      <Card className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="flex-1">
            <Input
              aria-label="Search students by name, bio, or college"
              placeholder="Search name, bio, or college..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant={filtersOpenMobile ? 'secondary' : 'outline'}
              size="md"
              className="lg:hidden flex-1 sm:flex-none"
              onClick={() => setFiltersOpenMobile((prev) => !prev)}
              leftIcon={<Filter className="w-4 h-4" aria-hidden="true" />}
              aria-expanded={filtersOpenMobile}
            >
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}
            </Button>

            {activeFilterCount > 0 && (
              <Button
                variant="ghost"
                size="md"
                onClick={handleResetFilters}
                leftIcon={<X className="w-4 h-4" aria-hidden="true" />}
              >
                Clear
              </Button>
            )}

            <Button
              variant="outline"
              size="icon"
              onClick={fetchResults}
              disabled={loading}
              aria-label="Refresh partner results"
              title="Refresh results"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            </Button>
          </div>
        </div>

        {/* Detailed Filter Grid (always visible on lg+, toggled on smaller viewports) */}
        <div className={`${filtersOpenMobile ? 'block' : 'hidden'} lg:block pt-3 border-t border-border space-y-3`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            <Input
              aria-label="Filter by teaching skill"
              placeholder="Skill (e.g. Python, React)"
              value={skillFilter}
              onChange={(e) => {
                setSkillFilter(e.target.value);
                setPage(1);
              }}
              leftIcon={<BookOpen className="w-4 h-4" />}
            />

            <Input
              aria-label="Filter by college or university"
              placeholder="University / Campus"
              value={collegeFilter}
              onChange={(e) => {
                setCollegeFilter(e.target.value);
                setPage(1);
              }}
              leftIcon={<GraduationCap className="w-4 h-4" />}
            />

            <Input
              aria-label="Filter by branch or department"
              placeholder="Branch (e.g. CS, EE)"
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setPage(1);
              }}
            />

            {viewMode === 'recommended' ? (
              <Input
                aria-label="Filter by language"
                placeholder="Language (e.g. English)"
                value={languageFilter}
                onChange={(e) => {
                  setLanguageFilter(e.target.value);
                  setPage(1);
                }}
              />
            ) : (
              <Input
                aria-label="Filter by semester"
                placeholder="Semester (e.g. 5th Sem)"
                value={semesterFilter}
                onChange={(e) => {
                  setSemesterFilter(e.target.value);
                  setPage(1);
                }}
              />
            )}

            {viewMode === 'recommended' && (
              <Select
                aria-label="Filter by preferred learning mode"
                value={preferredMode}
                onChange={(e) => {
                  setPreferredMode(e.target.value);
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'Any Learning Mode' },
                  { value: 'ONLINE', label: 'Online Only' },
                  { value: 'IN_PERSON', label: 'In-Person Only' },
                  { value: 'HYBRID', label: 'Hybrid' },
                ]}
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-foreground-muted pt-1">
          <span>
            Showing <strong className="text-foreground">{totalItems}</strong>{' '}
            {totalItems === 1 ? 'student' : 'students'}
            {activeFilterCount > 0 ? ` (${activeFilterCount} filter${activeFilterCount === 1 ? '' : 's'} applied)` : ''}
          </span>
          {viewMode === 'recommended' && (
            <span className="hidden sm:inline">
              Ranked by overlap in skills, goals, languages, and study mode
            </span>
          )}
        </div>
      </Card>

      {/* Results Area */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="p-5 h-60 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-10 h-10 rounded-full" />
                  <div className="space-y-2 flex-1">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <Skeleton className="h-8 w-full" />
            </Card>
          ))}
        </div>
      ) : error ? (
        <Alert variant="error" title="Unable to load partners">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={fetchResults}>
              Retry
            </Button>
          </div>
        </Alert>
      ) : (viewMode === 'recommended' && recommendations.length === 0) ||
        (viewMode === 'directory' && directoryStudents.length === 0) ? (
        <EmptyState
          icon={<Compass className="w-6 h-6" />}
          title="No learning partners found"
          description={
            activeFilterCount > 0
              ? 'No students matched your current filters. Try widening your skill or campus criteria.'
              : 'Add your teaching skills and learning goals in your profile to receive partner suggestions.'
          }
          action={
            activeFilterCount > 0
              ? { label: 'Clear Filters', variant: 'outline', onClick: handleResetFilters }
              : { label: 'Edit Academic Profile', href: '/profile/edit' }
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {viewMode === 'recommended'
            ? recommendations.map((rec) => (
                <StudentCard
                  key={rec.student.id}
                  student={rec.student}
                  recommendation={rec}
                  onRefresh={fetchResults}
                />
              ))
            : directoryStudents.map((st) => (
                <StudentCard key={st.id} student={st} onRefresh={fetchResults} />
              ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            leftIcon={<ChevronLeft className="w-4 h-4" aria-hidden="true" />}
          >
            Previous
          </Button>
          <span className="text-xs sm:text-sm text-foreground-secondary font-medium">
            Page <strong className="text-foreground">{page}</strong> of{' '}
            <strong className="text-foreground">{totalPages}</strong>
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            rightIcon={<ChevronRight className="w-4 h-4" aria-hidden="true" />}
          >
            Next
          </Button>
        </div>
      )}
    </PageContainer>
  );
};
