// Asset module declarations (upstream used `vite/client` types).
declare module '*.md?raw' {
	const content: string
	export default content
}
