/**
 * Mask + AI-cursor styles, injected at runtime.
 *
 * Dark Pattern Hunter change: upstream used CSS modules
 * (SimulatorMask.module.css, cursor.module.css). The extension's content
 * script is built as a standalone IIFE whose build drops CSS modules, so the
 * same rules live here and are injected into the page once. Class names are
 * prefixed to avoid colliding with page styles; SVGs are inlined.
 */

const BORDER_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><g><path d="M 15 42 L 15 36.99 Q 15 31.99 23.7 31.99 L 28.05 31.99 Q 32.41 31.99 32.41 21.99 L 32.41 17 Q 32.41 12 41.09 16.95 L 76.31 37.05 Q 85 42 76.31 46.95 L 41.09 67.05 Q 32.41 72 32.41 62.01 L 32.41 57.01 Q 32.41 52.01 23.7 52.01 L 19.35 52.01 Q 15 52.01 15 47.01 Z" fill="none" stroke="#000000" stroke-width="6" stroke-miterlimit="10" style="stroke: light-dark(rgb(0, 0, 0), rgb(255, 255, 255));"/></g></svg>'

const FILL_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><g style="filter: drop-shadow(light-dark(rgba(0, 0, 0, 0.4), rgba(237, 237, 237, 0.4)) 3px 4px 4px);"><path d="M 15 42 L 15 36.99 Q 15 31.99 23.7 31.99 L 28.05 31.99 Q 32.41 31.99 32.41 21.99 L 32.41 17 Q 32.41 12 41.09 16.95 L 76.31 37.05 Q 85 42 76.31 46.95 L 41.09 67.05 Q 32.41 72 32.41 62.01 L 32.41 57.01 Q 32.41 52.01 23.7 52.01 L 19.35 52.01 Q 15 52.01 15 47.01 Z" fill="#ffffff" stroke="none" style="fill: #ffffff;"/></g></svg>'

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`

export const styles = {
	wrapper: 'dph-pa-mask-wrapper',
	visible: 'dph-pa-mask-visible',
} as const

export const cursorStyles = {
	cursor: 'dph-pa-cursor',
	cursorBorder: 'dph-pa-cursor-border',
	cursorFilling: 'dph-pa-cursor-filling',
	cursorRipple: 'dph-pa-cursor-ripple',
	clicking: 'dph-pa-cursor-clicking',
} as const

const CSS = `
.${styles.wrapper} {
	position: fixed;
	inset: 0;
	z-index: 2147483641;
	cursor: wait;
	overflow: hidden;
	display: none;
}
.${styles.wrapper}.${styles.visible} {
	display: block;
}
.${cursorStyles.cursor} {
	position: absolute;
	width: var(--cursor-size, 75px);
	height: var(--cursor-size, 75px);
	pointer-events: none;
	z-index: 10000;
}
.${cursorStyles.cursorBorder} {
	position: absolute;
	width: 100%;
	height: 100%;
	background: linear-gradient(45deg, rgb(57, 182, 255), rgb(189, 69, 251));
	mask-image: ${svgUrl(BORDER_SVG)};
	-webkit-mask-image: ${svgUrl(BORDER_SVG)};
	mask-size: 100% 100%;
	-webkit-mask-size: 100% 100%;
	mask-repeat: no-repeat;
	-webkit-mask-repeat: no-repeat;
	transform-origin: center;
	transform: rotate(-135deg) scale(1.2);
	margin-left: -10px;
	margin-top: -18px;
}
.${cursorStyles.cursorFilling} {
	position: absolute;
	width: 100%;
	height: 100%;
	background: ${svgUrl(FILL_SVG)};
	background-size: 100% 100%;
	background-repeat: no-repeat;
	transform-origin: center;
	transform: rotate(-135deg) scale(1.2);
	margin-left: -10px;
	margin-top: -18px;
}
.${cursorStyles.cursorRipple} {
	position: absolute;
	width: 100%;
	height: 100%;
	pointer-events: none;
	margin-left: -50%;
	margin-top: -50%;
}
.${cursorStyles.cursorRipple}::after {
	content: '';
	opacity: 0;
	position: absolute;
	inset: 0;
	border: 4px solid rgba(57, 182, 255, 1);
	border-radius: 50%;
}
.${cursorStyles.cursor}.${cursorStyles.clicking} .${cursorStyles.cursorRipple}::after {
	animation: dph-pa-cursor-ripple 300ms ease-out forwards;
}
@keyframes dph-pa-cursor-ripple {
	0% { transform: scale(0); opacity: 1; }
	100% { transform: scale(2); opacity: 0; }
}
`

const STYLE_ID = 'dph-page-agent-mask-styles'

/** Inject the mask/cursor stylesheet once per document. */
export function ensureMaskStyles(doc: Document = document): void {
	if (doc.getElementById(STYLE_ID)) return
	const style = doc.createElement('style')
	style.id = STYLE_ID
	style.textContent = CSS
	;(doc.head ?? doc.documentElement).appendChild(style)
}
