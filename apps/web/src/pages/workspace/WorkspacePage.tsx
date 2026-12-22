import React, { useState, useEffect } from 'react';
import type { LearningResourceDto } from '@skillswap/shared';
import { apiService } from '../../services/api.js';
import { ResourceCard } from '../../components/workspace/ResourceCard.js';
import { NoteEditor } from '../../components/workspace/NoteEditor.js';
import { FileUpload } from '../../components/workspace/FileUpload.js';
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Tabs,
  Textarea,
} from '../../components/ui/index.js';
import { PageContainer } from '../../layouts/PageContainer.js';
import {
  FileText,
  Link as LinkIcon,
  Code,
  Upload,
  Plus,
  Search,
  Lock,
  Globe,
} from 'lucide-react';

export const WorkspacePage: React.FC = () => {
  const [resources, setResources] = useState<LearningResourceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [activeTab, setActiveTab] = useState<'ALL' | 'NOTE' | 'CODE' | 'LINK' | 'DOCUMENT'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [privacyFilter, setPrivacyFilter] = useState<'ALL' | 'PRIVATE' | 'SHARED'>('ALL');

  // Modals
  const [isNoteEditorOpen, setIsNoteEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<LearningResourceDto | null>(null);
  const [isFileUploadOpen, setIsFileUploadOpen] = useState(false);
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [isCodeModalOpen, setIsCodeModalOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  // Link form state
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkDesc, setLinkDesc] = useState('');
  const [linkPrivate, setLinkPrivate] = useState(false);

  // Code form state
  const [codeTitle, setCodeTitle] = useState('');
  const [codeContent, setCodeContent] = useState('');
  const [codeLang, setCodeLang] = useState('typescript');
  const [codeDesc, setCodeDesc] = useState('');
  const [codePrivate, setCodePrivate] = useState(false);

  const fetchResources = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiService.resources.list();
      if (res.data) {
        setResources(res.data);
      } else if (res.error) {
        setError(res.error);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load workspace resources');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResources();
  }, []);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this resource?')) return;
    setActionFeedback(null);
    const res = await apiService.resources.delete(id);
    if (res.error) {
      setActionFeedback({ variant: 'error', message: res.error });
      return;
    }
    setActionFeedback({ variant: 'success', message: 'Resource deleted successfully.' });
    fetchResources();
  };

  const handleCreateLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!linkTitle.trim() || !linkUrl.trim()) {
      setModalError('Title and URL are required');
      return;
    }
    if (!/^https?:\/\//i.test(linkUrl.trim())) {
      setModalError('URL must start with http:// or https://');
      return;
    }

    setModalSubmitting(true);
    try {
      const res = await apiService.resources.create({
        type: 'LINK',
        title: linkTitle.trim(),
        url: linkUrl.trim(),
        description: linkDesc.trim() || undefined,
        isPrivate: linkPrivate,
      });

      if (res.error) {
        setModalError(res.error);
        return;
      }

      if (res.data) {
        setIsLinkModalOpen(false);
        setLinkTitle('');
        setLinkUrl('');
        setLinkDesc('');
        setActionFeedback({ variant: 'success', message: 'Link saved to workspace.' });
        fetchResources();
      }
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Unable to save link. Please try again.');
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(null);
    if (!codeTitle.trim() || !codeContent.trim()) {
      setModalError('Snippet title and code content are required');
      return;
    }

    setModalSubmitting(true);
    try {
      const res = await apiService.resources.create({
        type: 'CODE',
        title: codeTitle.trim(),
        content: codeContent,
        language: codeLang,
        description: codeDesc.trim() || undefined,
        isPrivate: codePrivate,
      });

      if (res.error) {
        setModalError(res.error);
        return;
      }

      if (res.data) {
        setIsCodeModalOpen(false);
        setCodeTitle('');
        setCodeContent('');
        setCodeDesc('');
        setActionFeedback({ variant: 'success', message: 'Code snippet saved to workspace.' });
        fetchResources();
      }
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : 'Unable to save code snippet. Please try again.');
    } finally {
      setModalSubmitting(false);
    }
  };

  // Filtered resources
  const filteredResources = resources.filter((r) => {
    if (activeTab !== 'ALL' && r.type !== activeTab) return false;
    if (privacyFilter === 'PRIVATE' && !r.isPrivate) return false;
    if (privacyFilter === 'SHARED' && r.isPrivate) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = r.title.toLowerCase().includes(q);
      const matchDesc = r.description?.toLowerCase().includes(q);
      const matchContent = r.content?.toLowerCase().includes(q);
      return matchTitle || matchDesc || matchContent;
    }
    return true;
  });

  return (
    <PageContainer className="space-y-6">
      <PageHeader
        title="Learning Resources"
        description="Organize plain-text notes, external links, code snippets, and uploaded study materials."
        actions={
          <>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<FileText className="w-4 h-4" aria-hidden="true" />}
              onClick={() => {
                setEditingNote(null);
                setIsNoteEditorOpen(true);
              }}
            >
              New Note
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Code className="w-4 h-4" aria-hidden="true" />}
              onClick={() => {
                setModalError(null);
                setIsCodeModalOpen(true);
              }}
            >
              Code Snippet
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<LinkIcon className="w-4 h-4" aria-hidden="true" />}
              onClick={() => {
                setModalError(null);
                setIsLinkModalOpen(true);
              }}
            >
              Share Link
            </Button>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Upload className="w-4 h-4" aria-hidden="true" />}
              onClick={() => setIsFileUploadOpen(true)}
            >
              Upload File
            </Button>
          </>
        }
      />

      {error && (
        <Alert variant="error">
          <div className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button size="sm" variant="outline" onClick={fetchResources}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {actionFeedback && (
        <Alert variant={actionFeedback.variant} onClose={() => setActionFeedback(null)}>
          {actionFeedback.message}
        </Alert>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="w-full sm:w-80">
          <Input
            aria-label="Search resources"
            placeholder="Search notes, links, code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>

        <Tabs
          activeTab={privacyFilter}
          onChange={(tab) => setPrivacyFilter(tab as typeof privacyFilter)}
          ariaLabel="Visibility filter"
          tabs={[
            { id: 'ALL', label: 'All Visibility' },
            { id: 'SHARED', label: 'Shared', icon: <Globe className="w-3.5 h-3.5" /> },
            { id: 'PRIVATE', label: 'Private', icon: <Lock className="w-3.5 h-3.5" /> },
          ]}
        />
      </div>

      <Tabs
        activeTab={activeTab}
        onChange={(tab) => setActiveTab(tab as typeof activeTab)}
        ariaLabel="Resource category"
        tabs={[
          { id: 'ALL', label: 'All Types' },
          { id: 'NOTE', label: 'Notes', icon: <FileText className="w-4 h-4" /> },
          { id: 'CODE', label: 'Code Snippets', icon: <Code className="w-4 h-4" /> },
          { id: 'LINK', label: 'External Links', icon: <LinkIcon className="w-4 h-4" /> },
          { id: 'DOCUMENT', label: 'Documents', icon: <Upload className="w-4 h-4" /> },
        ]}
      />

      {/* Grid of Resources */}
      {loading ? (
        <div className="py-20 text-center text-foreground-muted text-sm">
          Loading workspace resources...
        </div>
      ) : filteredResources.length === 0 ? (
        <EmptyState
          icon={<FileText className="w-8 h-8" />}
          title="No resources found"
          description={
            searchQuery
              ? 'No resources matched your search query.'
              : 'Your workspace is currently empty. Start taking notes or share code snippets with friends!'
          }
          action={{
            label: 'Create Your First Note',
            icon: <Plus className="w-4 h-4" />,
            onClick: () => {
              setEditingNote(null);
              setIsNoteEditorOpen(true);
            },
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredResources.map((res) => (
            <ResourceCard
              key={res.id}
              resource={res}
              onEdit={(r) => {
                setEditingNote(r);
                setIsNoteEditorOpen(true);
              }}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <Dialog
        isOpen={isNoteEditorOpen}
        onClose={() => {
          setIsNoteEditorOpen(false);
          setEditingNote(null);
        }}
        title={editingNote ? 'Edit Study Note' : 'Create Study Note'}
        size="xl"
      >
        <NoteEditor
          initialNote={editingNote}
          onSuccess={() => {
            setIsNoteEditorOpen(false);
            setEditingNote(null);
            fetchResources();
          }}
          onCancel={() => {
            setIsNoteEditorOpen(false);
            setEditingNote(null);
          }}
        />
      </Dialog>

      <Dialog
        isOpen={isFileUploadOpen}
        onClose={() => setIsFileUploadOpen(false)}
        title="Upload Study File"
        size="lg"
      >
        <FileUpload
          onSuccess={() => {
            setIsFileUploadOpen(false);
            fetchResources();
          }}
          onCancel={() => setIsFileUploadOpen(false)}
        />
      </Dialog>

      <Dialog
        isOpen={isLinkModalOpen}
        onClose={() => !modalSubmitting && setIsLinkModalOpen(false)}
        title="Share External Link"
        size="md"
        closeDisabled={modalSubmitting}
      >
        <form onSubmit={handleCreateLink} className="space-y-4">
          {modalError && (
            <Alert variant="error" onClose={() => setModalError(null)}>
              {modalError}
            </Alert>
          )}
          <Input
            label="Title"
            required
            placeholder="e.g. Official TypeScript Handbook"
            value={linkTitle}
            onChange={(e) => setLinkTitle(e.target.value)}
          />
          <Input
            label="URL"
            type="url"
            required
            placeholder="https://..."
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
          />
          <Input
            label="Description"
            placeholder="Optional notes about this reference..."
            value={linkDesc}
            onChange={(e) => setLinkDesc(e.target.value)}
          />
          <Checkbox
            checked={linkPrivate}
            onChange={(e) => setLinkPrivate(e.target.checked)}
            label="Keep this link private (only visible to you)"
          />
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <Button variant="ghost" disabled={modalSubmitting} onClick={() => setIsLinkModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={modalSubmitting}>
              Save Link
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        isOpen={isCodeModalOpen}
        onClose={() => !modalSubmitting && setIsCodeModalOpen(false)}
        title="Save Code Snippet"
        size="lg"
        closeDisabled={modalSubmitting}
      >
        <form onSubmit={handleCreateCode} className="space-y-4">
          {modalError && (
            <Alert variant="error" onClose={() => setModalError(null)}>
              {modalError}
            </Alert>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Snippet Title"
              required
              placeholder="e.g. QuickSort in Python"
              value={codeTitle}
              onChange={(e) => setCodeTitle(e.target.value)}
            />
            <Select
              label="Language"
              value={codeLang}
              onChange={(e) => setCodeLang(e.target.value)}
              options={[
                { value: 'typescript', label: 'TypeScript' },
                { value: 'javascript', label: 'JavaScript' },
                { value: 'python', label: 'Python' },
                { value: 'java', label: 'Java' },
                { value: 'cpp', label: 'C++' },
                { value: 'sql', label: 'SQL' },
                { value: 'rust', label: 'Rust' },
              ]}
            />
          </div>
          <Textarea
            label="Code"
            rows={8}
            required
            placeholder="// Paste your code snippet here"
            value={codeContent}
            onChange={(e) => setCodeContent(e.target.value)}
            className="font-mono text-xs"
          />
          <Checkbox
            checked={codePrivate}
            onChange={(e) => setCodePrivate(e.target.checked)}
            label="Keep this code snippet private"
          />
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <Button variant="ghost" disabled={modalSubmitting} onClick={() => setIsCodeModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={modalSubmitting}>
              Save Snippet
            </Button>
          </div>
        </form>
      </Dialog>
    </PageContainer>
  );
};
