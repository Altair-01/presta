/** Ordre total (date, ID) : deux messages horodatés à l'identique restent paginables. */
export function messagesAvant(message: { id: string; created_at: string }): string {
  return `created_at.lt.${message.created_at},and(created_at.eq.${message.created_at},id.lt.${message.id})`;
}

export function presDuBas(position: {
  contentOffset: { y: number }; contentSize: { height: number }; layoutMeasurement: { height: number };
}): boolean {
  return position.contentSize.height - position.layoutMeasurement.height - position.contentOffset.y <= 80;
}
