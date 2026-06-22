import { ClassifierPlayground } from "../components/ClassifierPlayground";

export function ClassifierPage() {
  return (
    <div className="grid gap-5">
      <div>
        <h1 className="text-2xl font-semibold text-[#1f2328]">Classifier</h1>
        <p className="mt-1 text-sm text-[#6b7280]">Classify one sanitized log line into a strict semantic event.</p>
      </div>
      <ClassifierPlayground />
    </div>
  );
}
