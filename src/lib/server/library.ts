import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.pdf': 'application/pdf',
  '.json': 'application/json; charset=utf-8',
};

/** Saved pages keep their ticks in localStorage, which a sandbox blocks. This stands in, for that visit only. */
const STORAGE_STAND_IN = `<script>(()=>{for(const n of ['localStorage','sessionStorage']){const m=new Map();Object.defineProperty(window,n,{value:{getItem:k=>m.has(String(k))?m.get(String(k)):null,setItem:(k,v)=>{m.set(String(k),String(v))},removeItem:k=>{m.delete(String(k))},clear:()=>m.clear(),key:i=>[...m.keys()][i]??null,get length(){return m.size}}})}})()</script>`;

/**
 * Opens one file from the library folder. Only names that are really in the folder are accepted, so a
 * request can't reach anything else. Pages run sandboxed: they can't read the planner's own data.
 */
export async function openLibraryFile(name: string, folder = path.join(process.cwd(), 'library')): Promise<Response> {
  const type = TYPES[path.extname(name).toLowerCase()];
  const names = await readdir(folder).catch(() => [] as string[]);
  if (!type || !names.includes(name)) {
    return new Response('This document isn’t in the library folder on this computer.', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  const file = await readFile(path.join(folder, name));
  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  };
  if (!type.startsWith('text/html')) return new Response(new Uint8Array(file), { headers });
  headers['Content-Security-Policy'] =
    'sandbox allow-scripts allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-downloads';
  const html = file.toString('utf8');
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html)?.[0] ?? '<!doctype html>';
  const rest = html.replace(/^\s*<!doctype[^>]*>/i, '');
  return new Response(`${doctype}<meta charset="utf-8">${STORAGE_STAND_IN}${rest}`, { headers });
}
