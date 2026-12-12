import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ResumeAnalyzer from './ResumeAnalyzer';
import { mockInterviewApi } from '../lib/mockInterviewApi';

vi.mock('../lib/mockInterviewApi', () => ({
  mockInterviewApi: {
    listResumes: vi.fn(),
    uploadResume: vi.fn(),
    updateResumeText: vi.fn(),
    analyzeResume: vi.fn(),
    tailorResume: vi.fn(),
    deleteResume: vi.fn(),
  },
}));

describe('ResumeAnalyzer', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  it('creates an editable job-tailored preview without running or replacing ATS analysis', async () => {
    const resume = {
      id: 'res-tailor',
      userId: 'u-1',
      fileName: 'resume.pdf',
      fileSize: 100,
      rawText: 'Candidate\nEngineer\ncandidate@example.com\nExperience\nBuilt useful systems.',
      contactDetails: 'Engineer\ncandidate@example.com',
      parsed: {
        name: 'Candidate', summary: 'Engineer', education: [],
        experience: [{ company: 'Acme', title: 'Engineer', dates: '2024', bullets: ['Built useful systems.'] }],
        projects: [], skills: ['TypeScript'], certifications: [],
      },
      analysis: null, jobDescription: null, costMicroUsd: 0,
      createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
    };
    vi.mocked(mockInterviewApi.listResumes).mockResolvedValue({ resumes: [resume] });
    vi.mocked(mockInterviewApi.tailorResume).mockResolvedValue({
      tailoredResume: {
        summary: 'Engineer focused on dependable TypeScript services.',
        education: [],
        experience: [{ company: 'Acme', title: 'Engineer', dates: '2024', bullets: ['Built useful systems.'] }],
        projects: [], skills: ['TypeScript'], certifications: [],
      },
    });

    render(<MemoryRouter><ResumeAnalyzer /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole('tab', { name: /Professional Experience/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Tailor to a Job' }));
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'Senior TypeScript engineer to build reliable API platforms.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Tailored Draft' }));

    const preview = await screen.findByLabelText('Editable tailored resume') as HTMLTextAreaElement;
    expect(preview.value).toContain('candidate@example.com');
    expect(preview.value).toContain('dependable TypeScript services');
    fireEvent.change(preview, { target: { value: `${preview.value}\nEDITED BY USER` } });
    expect((screen.getByLabelText('Editable tailored resume') as HTMLTextAreaElement).value).toContain('EDITED BY USER');
    expect(mockInterviewApi.tailorResume).toHaveBeenCalledWith('res-tailor', 'Senior TypeScript engineer to build reliable API platforms.');
    expect(mockInterviewApi.analyzeResume).not.toHaveBeenCalled();
    expect(screen.queryByText('ATS Readiness Score')).toBeNull();
  });

  it('shows a retryable error state when tailoring fails', async () => {
    const resume = {
      id: 'res-fail', userId: 'u-1', fileName: 'resume.pdf', fileSize: 100, rawText: '', contactDetails: '',
      parsed: { name: 'Candidate', summary: null, education: [], experience: [], projects: [], skills: [], certifications: [] },
      analysis: null, jobDescription: null, costMicroUsd: 0,
      createdAt: '2026-12-10T00:00:00.000Z', updatedAt: '2026-12-10T00:00:00.000Z',
    };
    vi.mocked(mockInterviewApi.listResumes).mockResolvedValue({ resumes: [resume] });
    vi.mocked(mockInterviewApi.tailorResume).mockRejectedValue(new Error('AI is temporarily unavailable.'));

    render(<MemoryRouter><ResumeAnalyzer /></MemoryRouter>);
    await waitFor(() => expect(screen.getByRole('tab', { name: /Professional Experience/i })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Tailor to a Job' }));
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'A sufficiently long job description for retry handling.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Tailored Draft' }));
    expect((await screen.findByRole('alert')).textContent).toContain('AI is temporarily unavailable.');
    expect(screen.queryByLabelText('Editable tailored resume')).toBeNull();
  });

  it('switches from parsed data to full ATS feedback and back', async () => {
    const resume = {
          id: 'res-1',
          userId: 'u-1',
          fileName: 'resume.pdf',
          fileSize: 1024,
          rawText: 'Sample raw text',
          parsed: {
            name: 'Adrita Biswas',
            summary: 'Full-stack engineer building AI systems.',
            education: [{ institution: 'IIT', degree: 'B.Tech CS', years: '2020-2024', grade: '9.1 CGPA' }],
            experience: [
              {
                company: 'Acme',
                title: 'Software Engineer',
                dates: '2024-Present',
                bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3', 'Bullet 4'],
              },
            ],
            projects: [
              {
                name: 'Codewise',
                tech: ['TypeScript', 'Gemini API'],
                bullets: ['Built interview engine', 'Added ATS analyzer'],
              },
            ],
            skills: ['TypeScript', 'React', 'PostgreSQL'],
            certifications: ['AWS Certified Developer'],
          },
          analysis: null,
          jobDescription: null,
          costMicroUsd: 100,
          createdAt: '2026-12-10T00:00:00.000Z',
          updatedAt: '2026-12-10T00:00:00.000Z',
    };

    vi.mocked(mockInterviewApi.listResumes).mockResolvedValue({
      resumes: [resume],
    });

    render(
      <MemoryRouter>
        <ResumeAnalyzer />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Professional Experience/i })).toBeTruthy();
    });

    // Personal contact/social section must not exist
    expect(screen.queryByText('Summary & Contact')).toBeNull();

    // All separate section tabs are present
    const expTab = screen.getByRole('tab', { name: /Professional Experience/i });
    const skillsTab = screen.getByRole('tab', { name: /Skills/i });
    const projectsTab = screen.getByRole('tab', { name: /Projects/i });
    const educationTab = screen.getByRole('tab', { name: /Education/i });
    const certsTab = screen.getByRole('tab', { name: /Certifications/i });
    expect(screen.queryByRole('tab', { name: /^Summary$/i })).toBeNull();

    // Default active tab is Professional Experience; other sections are hidden until selected
    expect(expTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Bullet 4')).toBeTruthy();
    expect(screen.queryByText('Codewise')).toBeNull();
    expect(screen.queryByText('PostgreSQL')).toBeNull();

    // Switch to Skills
    fireEvent.click(skillsTab);
    expect(skillsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('PostgreSQL')).toBeTruthy();
    expect(screen.queryByText('Bullet 4')).toBeNull();

    // Switch to Projects
    fireEvent.click(projectsTab);
    expect(projectsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('Codewise')).toBeTruthy();
    expect(screen.getByText('Gemini API')).toBeTruthy();
    expect(screen.queryByText('PostgreSQL')).toBeNull();

    // Switch to Education
    fireEvent.click(educationTab);
    expect(educationTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText(/B\.Tech CS/)).toBeTruthy();

    // Switch to Certifications
    fireEvent.click(certsTab);
    expect(certsTab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('AWS Certified Developer')).toBeTruthy();

    vi.mocked(mockInterviewApi.analyzeResume).mockResolvedValue({
      resume: {
        ...resume,
        analysis: {
          ats_score: 88,
          section_feedback: [{ section: 'Projects', issues: ['Missing metrics'], suggestions: ['Add verified usage.'] }],
          bullet_rewrites: [{ original: 'Built internal tools.', improved: 'Built a tool used by 2,000 engineers.', why: 'Adds verified scale.' }],
          missing_sections: [],
          jd_match: null,
          top_priorities: ['Add measurable impact to project bullets.'],
        },
      },
    });

    fireEvent.click(screen.getByRole('tab', { name: /ATS report/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run ATS review' }));
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'ATS readiness score 88 out of 100' })).toBeTruthy();
      expect(screen.getByText('Top priorities')).toBeTruthy();
    });
    expect(mockInterviewApi.analyzeResume).toHaveBeenCalledWith('res-1');
    expect(screen.getByText('Add measurable impact to project bullets.')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Bullet improvements' }));
    expect(screen.getByText('Built a tool used by 2,000 engineers.')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Professional Experience/i })).toBeNull();
    expect(screen.queryByText('Bullet 4')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Parsed resume' }));
    expect(screen.getByRole('tab', { name: /Professional Experience/i })).toBeTruthy();
    expect(screen.getByText('AWS Certified Developer')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /ATS report/i }));
    expect(screen.getByRole('img', { name: 'ATS readiness score 88 out of 100' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: /Professional Experience/i })).toBeNull();
  });
});
