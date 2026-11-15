/**
 * The desktop Quick add form's Due field: either following today (null), so a tab left open overnight moves on to
 * the new day, or a date the user picked (`YYYY-MM-DD`, or '' for No date), which is kept.
 */
export type DueChoice = string | null

/** The form starts out following today. */
export const initialDue = (): DueChoice => null

/** What the user set the field to. Any pick is kept, today's date included. */
export const chooseDue = (value: string): DueChoice => value

/** The date the form shows and adds the task with. */
export const quickAddDue = (choice: DueChoice, today: string): string => choice ?? today
