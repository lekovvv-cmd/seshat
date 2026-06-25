import { ClassifierPlayground } from "../components/ClassifierPlayground";
import { SectionHeader } from "../components/ui/SectionHeader";

export function ClassifierPage() {
  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Rule Debugger"
        description="Evaluate one sanitized log line against the active deterministic schema."
      />
      <ClassifierPlayground />
    </div>
  );
}
