import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Assemble des classes Tailwind sans doublon (convention des composants shadcn / 21st.dev). */
export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes));
}
