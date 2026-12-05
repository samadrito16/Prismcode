export type SiteAction =
  | { type: 'theme'; value: 'dark' | 'light'; openSettings?: boolean }
  | { type: 'blueLight'; enabled: boolean }
  | { type: 'visibility'; value: 'public' | 'private' }
  | { type: 'habit'; name?: string; minutes?: number; openPlanner?: boolean }
  | { type: 'open'; destination: 'settings' | 'year' | 'profile' }
  | { type: 'habitName'; name: string }
  | { type: 'practice'; name: string; minutes: number; date?: string; daily?: boolean; oneTime?: boolean }
  | { type: 'practiceChoice'; daily: boolean; date?: string }
  | { type: 'practiceDate'; date: string }
  | { type: 'confirm' | 'cancel' | 'unsupported' };

// Match explicit commands on original user input, never on model output or page content.
export function parseSiteAction(input: string): SiteAction | undefined {
  const original = input.trim().replace(/^(?:(?:all right|alright|okay|ok|hey(?: prismcode)?)[,!.:]?\s+)+/i, '');
  const politeRequest = /^(?:can|could|would) you\s+/i.test(original);
  const text = original.replace(politeRequest ? /[.!?]+$/ : /[.!]+$/, '')
    .replace(/^(?:please\s+|(?:can|could|would) you\s+(?:please\s+)?)/i, '');
  if (!text || text.includes('?')) return;
  if (/^(?:yes(?:,? (?:please|confirm|do it))?|confirm(?: the change)?)$/i.test(text)) return { type: 'confirm' };
  if (/^(?:no(?:,? cancel)?|cancel(?: it| the change)?|don['’]t do it)$/i.test(text)) return { type: 'cancel' };
  const habitName = /^(?:call it|name it) (.+)$/i.exec(text);
  if (habitName) return { type: 'habitName', name: habitName[1] };
  const theme = /^(?:(?:open|go to) (?:my )?settings and )?(?:turn (?:on )?|switch to |enable |use |set (?:the )?theme to |change (?:the )?theme to )(dark|light)(?: mode| theme)?(?: on)?$/i.exec(text);
  if (theme) return { type: 'theme', value: theme[1].toLowerCase() as 'dark' | 'light', openSettings: /^(open|go)/i.test(text) };
  if (/^turn off dark mode$/i.test(text)) return { type: 'theme', value: 'light' };
  const filter = /^(?:turn|switch) (on|off) (?:the )?(?:prismcode )?blue[- ]light filter$/i.exec(text)
    ?? /^(?:turn|switch) (?:the )?(?:prismcode )?blue[- ]light filter (on|off)$/i.exec(text);
  if (filter) return { type: 'blueLight', enabled: filter[1].toLowerCase() === 'on' };
  const enableFilter = /^(enable|disable) (?:the )?(?:prismcode )?blue[- ]light filter$/i.exec(text);
  if (enableFilter) return { type: 'blueLight', enabled: enableFilter[1].toLowerCase() === 'enable' };
  const datePattern = '(today|tomorrow|\\d{4}-\\d{2}-\\d{2})';
  const date = new RegExp('^(?:on |for )?' + datePattern + '$', 'i').exec(text);
  if (date) return { type: 'practiceDate', date: date[1].toLowerCase() };
  if (/^(?:a )?(?:daily(?: habit)?|every day)$/i.test(text)) return { type: 'practiceChoice', daily: true };
  const once = new RegExp('^(?:a )?(?:one[ -]time(?: entry| session)?|once)(?: (?:on |for )?' + datePattern + ')?$', 'i').exec(text);
  if (once) return { type: 'practiceChoice', daily: false, date: once[1]?.toLowerCase() };
  const practice = /^(?:add|create|schedule) (?:a )?(?:(daily|one[- ]time) )?(\d+|twenty)\s*[- ]?minutes? (.+?) session(?: (?:in|to|on) (?:my |the )?(?:year (?:planner|calendar)|calendar))?(?: (?:on |for )?(today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i.exec(text);
  if (practice) return { type: 'practice', name: practice[3], minutes: /^twenty$/i.test(practice[2]) ? 20 : Number(practice[2]),
    daily: practice[1]?.toLowerCase() === 'daily', oneTime: /^one/i.test(practice[1] ?? ''), date: practice[4]?.toLowerCase() };
  const visibility = /^(?:make my profile |(?:set|change) my profile(?: visibility)? to )(public|private)$/i.exec(text);
  if (visibility) return { type: 'visibility', value: visibility[1].toLowerCase() as 'public' | 'private' };
  const habit = /^(?:(?:go to|open) (?:my )?(?:year planner|calendar) and )?(?:add|create) (?:me )?(?:a )?(?:new )?(?:daily )?(?:(\d+)\s*[- ]?minutes?\s+)?habit(?: (?:called |named |to |for )?(.+))?$/i.exec(text);
  if (habit) {
    const name = habit[2]?.trim().replace(/^["“](.*)["”]$/, '$1');
    return { type: 'habit', name, minutes: habit[1] ? Number(habit[1]) : undefined, openPlanner: /^(open|go)/i.test(text) };
  }
  const page = /^(?:go to|open|show me) (?:my |the )?(settings|year planner|calendar|profile)$/i.exec(text)?.[1].toLowerCase();
  if (page) return { type: 'open', destination: page === 'calendar' || page === 'year planner' ? 'year' : page as 'profile' | 'settings' };
  if (/^(?:delete|remove|rename|edit|reset|change|publish|share) (?:all |my |the )?(?:account|profile|habits?|settings|calendar|planner)\b/i.test(text)) {
    return { type: 'unsupported' };
  }
}
