import { describe, expect, it } from 'vitest';
import { getAiAutocompleteSuggestions, isClearlyOffTopicQuery } from './aiAutocompleteSuggestions';

describe('getAiAutocompleteSuggestions', () => {
  it('handles conversational queries like "what is bigO"', () => {
    const suggestions = getAiAutocompleteSuggestions({
      mode: 'concept',
      query: 'what is bigO',
    });

    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]?.label).toMatch(/Big-O/i);
  });

  it('returns ranked concept and problem suggestions when typing in Ask mode', () => {
    const suggestions = getAiAutocompleteSuggestions({
      mode: 'concept',
      query: 'binary',
      problems: [
        {
          id: 'binary-search',
          title: 'Binary Search',
          topics: ['Binary Search'],
        },
      ],
    });

    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]?.label).toMatch(/Binary Search/i);
  });

  it('matches broad CS topics such as OS deadlocks and TCP/UDP', () => {
    const osSuggestions = getAiAutocompleteSuggestions({ mode: 'concept', query: 'os deadlock' });
    expect(osSuggestions.some((item) => /Deadlocks/i.test(item.label))).toBe(true);

    const netSuggestions = getAiAutocompleteSuggestions({ mode: 'concept', query: 'tcp vs udp' });
    expect(netSuggestions.some((item) => /TCP vs UDP/i.test(item.label))).toBe(true);
  });

  it('blocks off-topic queries like cricket scores with the CS guardrail', () => {
    expect(isClearlyOffTopicQuery('cricket scores')).toBe(true);
    expect(isClearlyOffTopicQuery('today ipl match score')).toBe(true);
    expect(getAiAutocompleteSuggestions({ mode: 'concept', query: 'cricket scores' })).toEqual([]);
  });

  it('returns guide feature suggestions in Guide mode', () => {
    const suggestions = getAiAutocompleteSuggestions({
      mode: 'site_help',
      query: 'daily',
    });

    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions[0]?.category).toBe('Feature');
    expect(suggestions[0]?.label).toMatch(/Daily Challenges/i);
  });

  it('returns empty array when query is blank', () => {
    expect(getAiAutocompleteSuggestions({ mode: 'concept', query: '   ' })).toEqual([]);
  });
});
