export type BillingCycle = "monthly" | "yearly";

export interface Subscription {
  id: string;
  name: string;
  price: number;
  currency: string;
  cycle: BillingCycle;
  renewalDate: string;
  reminderDays: number;
  reminderIntervals?: number[];
  active: boolean;
  createdAt: number;
  notifiedFor?: string;
}

export interface RenewalPrompt {
  id: string;
  name: string;
  price: number;
  currency: string;
  from: string;
  to: string;
}

export interface Reminder {
  id: string;
  name: string;
  price: number;
  currency: string;
  daysLeft: number;
}