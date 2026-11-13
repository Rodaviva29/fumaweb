/**
 * A name as a path segment: lower case, ASCII, dashes.
 *
 * `Configurações Avançadas` becomes `configuracoes-avancadas`. The accents
 * are folded rather than kept because the result is a URL, and an accented
 * one is a string of `%C3%A7` wherever it gets pasted. The words themselves
 * are not lost: a folder's title is stored apart from its directory name.
 *
 * On its own, with no imports, because both sides need it -- the server to
 * name what it writes, and the editor to show that name before it is written.
 */
export function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/**
 * A path typed into a setting, as segments: `/informations/faq ` becomes
 * `informations/faq`. Each segment is slugified on its own, so the slashes
 * between them survive -- slugifying the whole thing turned them into dashes.
 */
export function slugifyPath(value: string): string {
  return value.split('/').map(slugify).filter(Boolean).join('/');
}

/**
 * The directory a folder should have once its title is `title`.
 *
 * The directory follows the title only while it was derived from it. A folder
 * called `getting-started` and titled "Start here" was named on purpose, and
 * correcting a typo in the title must not move every URL under it.
 */
export function folderSlugFor(current: { name: string; title: string }, title: string): string {
  const derived = slugify(current.title) === current.name;
  return derived ? slugify(title) || current.name : current.name;
}
