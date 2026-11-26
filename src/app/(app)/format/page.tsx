import fs from "node:fs/promises";
import path from "node:path";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getPageUser } from "@/lib/pageUser";

export const dynamic = "force-dynamic";

export default async function FormatPage() {
  await getPageUser();
  const md = await fs.readFile(path.join(process.cwd(), "docs", "PROGRESS-FORMAT.md"), "utf8");
  return (
    <article className="card md-doc">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => <a href={href?.startsWith("templates/") ? `/${href}` : href}>{children}</a>,
          table: ({ children }) => (
            <div className="tscroll">
              <table className="table">{children}</table>
            </div>
          ),
        }}
      >
        {md}
      </ReactMarkdown>
    </article>
  );
}
