import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
const {outputFiles:[bundle]}=await build({
 stdin:{contents:'import {createRoot} from "react-dom/client"; import Page from "./app/page"; createRoot(document.querySelector("#root")).render(<Page/>);',loader:'tsx',resolveDir:process.cwd()},
 bundle:true,write:false,minify:true,jsx:'automatic',loader:{'.css':'empty'},define:{'process.env.NEXT_PUBLIC_SUPABASE_URL':'undefined','process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY':'undefined','process.env.NODE_ENV':'"production"'}
})
const art=readFileSync('public/coast.webp').toString('base64')
const css=readFileSync('app/style.css','utf8').replace('/coast.webp','data:image/webp;base64,'+art)
writeFileSync('preview.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Plan My Day | Offline preview</title><style>${css}</style><div id="root"></div><script>${bundle.text.replaceAll('</script','<\\/script')}</script></html>`)
