/** Numéro de portable unique pour un compte de test : obligatoire depuis le 17/10/2026, et unique en base. */
export function numeroTest(): string {
  return `+22177${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
}
