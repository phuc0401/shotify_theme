// Minimal Shopify-flavoured Liquid renderer for unit tests of regnum-* snippets and sections.
import { Liquid } from 'liquidjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const engine = new Liquid({
  root: [join(ROOT, 'snippets'), join(ROOT, 'sections')],
  extname: '.liquid',
  strictFilters: true,
});

const kw = (args) => Object.fromEntries(args.filter(Array.isArray));

engine.registerFilter('money', (cents) => `$${(Number(cents) / 100).toFixed(2)}`);
engine.registerFilter('money_with_currency', (cents) => `$${(Number(cents) / 100).toFixed(2)} USD`);
engine.registerFilter('t', (key) => key);
engine.registerFilter('standard_event_data', () => '{}');
engine.registerFilter('inline_asset_content', () => '<svg></svg>');
engine.registerFilter('placeholder_svg_tag', () => '<svg></svg>');
engine.registerFilter('asset_url', (name) => `/assets/${name}`);
// Shopify inserts the size before the extension: photo.jpg -> photo_400x.jpg
engine.registerFilter('asset_img_url', (name, size = 'small') => `/assets/${name.replace(/(\.\w+)$/, `_${size}$1`)}`);
engine.registerFilter('image_url', (img, ...args) => {
  const { width } = kw(args);
  const src = typeof img === 'string' ? img : img?.src;
  return width ? `${src}?width=${width}` : src;
});
engine.registerFilter('image_tag', (url, ...args) => {
  const o = kw(args);
  const attrs = ['alt', 'class', 'width', 'height', 'loading', 'sizes']
    .filter((k) => o[k] !== undefined)
    .map((k) => ` ${k}="${o[k]}"`)
    .join('');
  return `<img src="${url}"${attrs}>`;
});
engine.registerFilter('preload_tag', (url, ...args) => {
  const attrs = Object.entries(kw(args))
    .map(([k, v]) => (v === true ? ` ${k}` : ` ${k}="${v}"`))
    .join('');
  return `<link href="${url}" rel="preload"${attrs}>`;
});
engine.registerFilter('stylesheet_tag', (url) => `<link rel="stylesheet" href="${url}" media="all">`);

// Tags whose content renders nothing in tests: skip tokens up to the matching end tag.
function skipTag(name) {
  return {
    parse(tagToken, remainTokens) {
      let token = remainTokens.shift();
      while (token && token.name !== `end${name}`) token = remainTokens.shift();
      if (!token) throw new Error(`tag ${tagToken.getText()} not closed`);
    },
    render() {
      return '';
    },
  };
}
engine.registerTag('schema', skipTag('schema'));
engine.registerTag('javascript', skipTag('javascript'));
engine.registerTag('doc', skipTag('doc'));

// Block tags that render their Liquid content, wrapped in `before` and `after`.
function wrapTag(name, before = '', after = '') {
  return {
    parse(tagToken, remainTokens) {
      this.tpls = [];
      const stream = this.liquid.parser
        .parseStream(remainTokens)
        .on(`tag:end${name}`, () => stream.stop())
        .on('template', (tpl) => this.tpls.push(tpl))
        .on('end', () => {
          throw new Error(`tag ${tagToken.getText()} not closed`);
        });
      stream.start();
    },
    *render(ctx, emitter) {
      emitter.write(before);
      yield this.liquid.renderer.renderTemplates(this.tpls, ctx, emitter);
      emitter.write(after);
    },
  };
}
engine.registerTag('style', wrapTag('style', '<style>', '</style>'));
engine.registerTag('form', wrapTag('form', '<form>', '</form>'));
engine.registerTag('paginate', wrapTag('paginate'));

export function renderString(src, context = {}) {
  // Shopify exposes theme settings and the current section inside rendered snippets too.
  const { settings, section } = context;
  return engine.parseAndRender(src, context, { globals: { settings, section } });
}

export function renderFile(relPath, context = {}) {
  return renderString(readFileSync(join(ROOT, relPath), 'utf8'), context);
}

export function read(relPath) {
  return readFileSync(join(ROOT, relPath), 'utf8');
}
