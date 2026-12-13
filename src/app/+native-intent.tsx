export function redirectSystemPath({ path }: { path: string }) {
    return path.includes("auth/callback") ? "/" : path;
}
