/**
 * Checks whether the package bundling this helper can resolve the specifier.
 */
export default function isResolvable(specifier: string): boolean {
	try {
		import.meta.resolve(specifier);

		return true;
	} catch {
		return false;
	}
}
