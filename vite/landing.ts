// Puts the landing into index.html (0.10, spec/landing.md): its text as HTML,
// its styles, and the tags messengers read. They do not run scripts, neither
// does a search engine at first, and a person reads before the scripts arrive.

import { createServer, type HtmlTagDescriptor, type Plugin, type Rolldown } from 'vite';

const SITE = 'https://callofdungeons.web.app';
const IMAGE = '/preview.png'; // mockup «Preview», 1200 × 630

type Prerendered = { html: string; title: string; description: string; heading: string; imageAlt: string };

/** Renders the component with a Vite server of its own, so CSS class names and JSON are the same as in the build. */
async function prerender(root: string): Promise<Prerendered> {
  const server = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    // No `NODE_ENV=production` here: only the HTML is taken.
  });
  try {
    const { prerendered } = (await server.ssrLoadModule('/src/landing/prerender.tsx')) as { prerendered: Prerendered };
    return prerendered;
  } finally {
    await server.close();
  }
}

const chunkOf = (bundle: Rolldown.OutputBundle, file: string) =>
  Object.values(bundle).find((c): c is Rolldown.OutputChunk => c.type === 'chunk' && c.facadeModuleId?.endsWith(file) === true);

/** The chunk and everything it imports. */
function withImports(bundle: Rolldown.OutputBundle, chunk: Rolldown.OutputChunk, seen = new Set<Rolldown.OutputChunk>()) {
  if (seen.has(chunk)) return seen;
  seen.add(chunk);
  for (const name of chunk.imports) {
    const next = bundle[name];
    if (next?.type === 'chunk') withImports(bundle, next, seen);
  }
  return seen;
}

export function landing(): Plugin {
  let root = '';
  return {
    name: 'landing-html',
    configResolved(config) {
      root = config.root;
    },
    transformIndexHtml: {
      order: 'post',
      async handler(html, { bundle }) {
        const page = await prerender(root);
        const meta = (attrs: Record<string, string>): HtmlTagDescriptor => ({ tag: 'meta', attrs, injectTo: 'head' });
        const tags: HtmlTagDescriptor[] = [
          meta({ name: 'description', content: page.description }),
          meta({ property: 'og:type', content: 'website' }),
          meta({ property: 'og:locale', content: 'uk_UA' }),
          meta({ property: 'og:site_name', content: page.heading }),
          meta({ property: 'og:url', content: `${SITE}/` }),
          meta({ property: 'og:title', content: page.title }),
          meta({ property: 'og:description', content: page.description }),
          meta({ property: 'og:image', content: SITE + IMAGE }),
          meta({ property: 'og:image:width', content: '1200' }),
          meta({ property: 'og:image:height', content: '630' }),
          meta({ property: 'og:image:alt', content: page.imageAlt }),
          meta({ name: 'twitter:card', content: 'summary_large_image' }),
        ];
        if (bundle) {
          const mount = chunkOf(bundle, '/src/landing/mount.tsx');
          const app = chunkOf(bundle, '/src/app/start.tsx');
          if (!mount || !app) throw new Error('landing: the chunks of the landing and of the app are not found');
          // The landing is seen before its script: its styles come with the page.
          const css = new Set([...withImports(bundle, mount)].flatMap((c) => [...(c.viteMetadata?.importedCss ?? [])]));
          for (const file of css) {
            if (!html.includes(file)) tags.push({ tag: 'link', attrs: { rel: 'stylesheet', crossorigin: '', href: `/${file}` }, injectTo: 'head' });
          }
          // The app is not found out about only from main.tsx: no extra round trip for a sheet.
          for (const chunk of withImports(bundle, app)) {
            if (!html.includes(chunk.fileName)) {
              tags.push({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: `/${chunk.fileName}` }, injectTo: 'head' });
            }
          }
        }
        // Functions: `$` in the text is not a replacement pattern.
        const filled = html.replace('%LANDING_TITLE%', () => page.title).replace('<!--landing-->', () => page.html);
        return { html: filled, tags };
      },
    },
  };
}
