/** Only admission and bounded projection run here. The synchronous host owns delivery. */
export async function prepareWalk<Admitted, Prepared>(
  admit: () => Admitted | undefined,
  project: (admitted: Admitted) => Prepared | undefined,
): Promise<Prepared | undefined> {
  const admitted = admit();
  return admitted === undefined ? undefined : project(admitted);
}
