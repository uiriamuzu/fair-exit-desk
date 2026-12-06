import { Attribution } from "../components/Attribution";
import { readFile } from "node:fs/promises";
import {basePath} from "../lib/links";
import path from "node:path";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
export async function getStaticProps() {
  const body = await readFile(
    path.resolve(process.cwd(), "../../cases/SUMMARY.md"),
    "utf8",
  );
  return { props: { body } };
}
export default function Cases({ body }: { body: string }) {
  return (
    <article className="panel cases">
      <Attribution />
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children, ...props }) => (
            <a {...props} href={(basePath?basePath+"/evidence/":"/api/case/")+props.href}>
              {children}
            </a>
          ),
        }}
      >
        {body}
      </Markdown>
    </article>
  );
}
