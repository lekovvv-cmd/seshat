import { ClassifierPlayground } from "../components/ClassifierPlayground";
import { SectionHeader } from "../components/ui/SectionHeader";

export function ClassifierPage() {
  return (
    <div className="grid gap-5">
      <SectionHeader
        title="Classifier"
        description="Classify one sanitized log line into a strict semantic event and inspect the deterministic why-matched path."
      />
      <ClassifierPlayground />
    </div>
  );
}
