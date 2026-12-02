// Product rules in one place, so numbers and names can change without touching logic.

export const CURRENCY_NAME = 'Kyōmei';
export const CURRENCY_SIGN = '共';

// School grades a student can register with.
export const GRADES = ['7', '8', '9', '10', '11', '12'] as const;

// Hearts, mistakes, video and solution (prompt 2, item 4): the same in diagnostics and in blocks.
export const HEARTS_START = 3;
export const HEARTS_MAX = 3;
export const EXTRA_TASK_PER_MISTAKE = 1;          // a mistake adds this many tasks of the same kind
export const THIRD_MISTAKE_ADDS_TASK = true;      // does the mistake that takes the last heart add a task
export const FREE_HELP_AT_ZERO_HEARTS = true;     // at 0 hearts the solution and video open for free
export const RECOVER_FIRST_CORRECT = 2;           // first correct answer at 0 hearts returns this many
export const RECOVER_SECOND_CORRECT = 1;          // the next correct answer returns this many
export const VIDEO_COST = 1;                      // hearts, available after the first mistake on a task
export const SOLUTION_COST = 2;
export const HELP_AFTER_MISTAKES = 1;             // help buttons appear after this many mistakes on a task

// Diagnostics (prompt 2, item 3).
export const WEAK_KIND_MISTAKES = 1;              // mistakes in a kind that mark it weak

// Daily block (prompt 2, item 6).
export const BLOCK_SIZES = [12, 17, 20];
export const BLOCK_MIN = 12;
export const BLOCK_MAX_TOPICS = 3;                // weak sections mixed into one block
export const MASTERY_WINDOW = 6;                  // last N answers in a kind
export const MASTERY_ACCURACY = 0.8;              // a kind stops being weak at this share of correct answers

// Kyōmei and streak (prompt 2, item 7).
export const BLOCK_REWARD = 100;                   // first finished block of the day
export const SHARE_CAP_PER_DAY: number | null = 100; // cap on the nightly share per student per day; null = off
export const DAY_OFFSET_MINUTES = 300;             // days are counted in Astana time (UTC+5)
export const SETTLE_MAX_DAYS = 60;                 // how far back an unsettled day is still paid out

// Freezes (prompt 2, item 8).
export const FREEZES_PER_MONTH = 5;                // a student may freeze this many days a month
export const FREEZE_AHEAD_DAYS = 14;               // a student may freeze today or up to this many days ahead
export const ADMIN_FREEZE_RANGE_DAYS = 60;         // a mentor may freeze days this far back or ahead
