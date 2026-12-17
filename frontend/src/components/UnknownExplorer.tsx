import { useEffect, useState } from "react";
import { getUnknowns, type UnknownGroup } from "../api/client";
import { Button } from "./Button";
import { Card, CardHeader } from "./ui/Card";

type Props = {
  onDebug: (group: UnknownGroup) => void;
  schemaPath: string;
};

function exportFixture(group: UnknownGroup, schemaPath: string) {
  const yaml = [
    "name: observed-unknown",
    "schema: " + JSON.stringify(schemaPath),
    "cases:",
    "  - input: " + JSON.stringify(group.example),
    "    service: " + JSON.stringify(group.service),
    "    expectedEventType: UNKNOWN",
    ""
  ].join("\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([yaml], { type: "text/yaml" }));
  link.download = "observed-unknown.yaml";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function UnknownExplorer({ onDebug, schemaPath }: Props) {
  const [query, setQuery] = useState({ snapshot: "", offset: 0 });
  const [data, setData] = useState<Awaited<ReturnType<typeof getUnknowns>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    setData(undefined);
    getUnknowns(query, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason.message);
    });
    return () => controller.abort();
  }, [query]);
  return <Card className="lg:col-span-2 min-w-0">
    <CardHeader title="UNKNOWN Explorer" description="Retained events grouped by service and normalized pattern. Each fixture captures the current UNKNOWN expectation." />
    <div className="flex flex-wrap gap-2 my-3 items-center">
      <Button onClick={() => setQuery({ snapshot: "", offset: 0 })}>Refresh groups</Button>
      <span className="text-muted">{error || (data ? data.count + " groups" : "Loading groups…")}</span>
      {data && data.count > 25 && <>
        <Button disabled={!query.offset} onClick={() => setQuery({ snapshot: data.snapshot, offset: query.offset - 25 })}>Previous groups</Button>
        <Button disabled={query.offset + 25 >= data.count} onClick={() => setQuery({ snapshot: data.snapshot, offset: query.offset + 25 })}>Next groups</Button>
      </>}
    </div>
    {data?.groups.map(group => <article key={group.service + ":" + group.pattern} className="border-t border-line py-4">
      <h3 className="text-sm break-words">{group.service} · {group.count} × {group.pattern}</h3>
      <pre className="my-3 text-xs text-muted whitespace-pre-wrap [overflow-wrap:anywhere]">{group.example}</pre>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => onDebug(group)}>Debug example</Button>
        <Button size="sm" onClick={() => exportFixture(group, schemaPath)}>Download fixture</Button>
      </div>
    </article>)}
  </Card>;
}
