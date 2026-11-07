/**
 * The one error type the editor API understands.
 *
 * It lives in its own module so modules that need to throw it -- content,
 * history -- can do so without importing each other and forming a cycle.
 */
export class ContentError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ContentError';
  }
}
