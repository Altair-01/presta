/** Une lecture commencée avant un changement de session ne peut plus revenir dans le cache. */
export function creerMemoireSession<T>({ lire, valide, identifiant, notifier }: {
  lire: () => Promise<T | null>;
  valide: (session: T | null) => boolean;
  identifiant: (session: T | null) => string | undefined;
  notifier: (session: T | null) => void;
}) {
  let memoire: T | null | undefined;
  let generation = 0;
  let lecture: Promise<T | null> | null = null;
  function courante(): Promise<T | null> {
    if (memoire !== undefined && valide(memoire)) return Promise.resolve(memoire);
    if (lecture) return lecture;
    const numero = generation;
    const promesse = Promise.resolve().then(lire).then((session) => {
      if (generation !== numero) return courante();
      const avant = memoire;
      memoire = session;
      if (avant !== undefined && identifiant(avant) !== identifiant(session)) notifier(session);
      return session;
    }, () => generation !== numero ? courante() : memoire ?? null).finally(() => {
      if (lecture === promesse) lecture = null;
    });
    lecture = promesse;
    return promesse;
  }
  return {
    courante,
    invalider() { generation += 1; memoire = undefined; lecture = null; },
  };
}
