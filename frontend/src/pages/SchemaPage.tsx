import { useEffect, useState } from "react";
import { getRawSchema, getSchema, updateSchema } from "../api/client";
import { SchemaEditor } from "../components/SchemaEditor";
import { EventSchema } from "../types";

export function SchemaPage() {
  const [rawSchema, setRawSchema] = useState("");
  const [schema, setSchema] = useState<EventSchema | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function refreshSchema() {
    setError(null);
    try {
      const [raw, parsed] = await Promise.all([getRawSchema(), getSchema()]);
      setRawSchema(raw);
      setSchema(parsed);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not load schema");
    }
  }

  async function applySchema() {
    setStatus(null);
    setError(null);
    try {
      const response = await updateSchema(rawSchema);
      if (response.ok) {
        setSchema(response.schema);
        setStatus(response.message);
      } else {
        setError(`${response.message}: ${JSON.stringify(response.issues)}`);
      }
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Schema update failed");
    }
  }

  function downloadSchema() {
    const blob = new Blob([rawSchema], { type: "text/yaml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "seshat-events.yaml";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function importSchema(file: File) {
    setStatus(null);
    setError(null);
    try {
      setRawSchema(await file.text());
      setStatus(`Imported ${file.name}. Review and apply the schema to update runtime state.`);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Could not import schema file");
    }
  }

  useEffect(() => {
    void refreshSchema();
  }, []);

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#1f2328]">Schema</h1>
        <p className="mt-1 text-sm text-[#6b7280]">Edit the deterministic event schema used by the runtime classifier.</p>
      </div>
      <SchemaEditor
        value={rawSchema}
        schema={schema}
        status={status}
        error={error}
        onChange={setRawSchema}
        onApply={applySchema}
        onDownload={downloadSchema}
        onImportFile={importSchema}
      />
    </div>
  );
}
