/** Version web de expo-sharing : le PDF passe deja par la fenetre d'impression, donc rien d'autre a faire. */
export async function isAvailableAsync(): Promise<boolean> {
  return true;
}
export async function shareAsync(): Promise<void> {}
export default { isAvailableAsync, shareAsync };