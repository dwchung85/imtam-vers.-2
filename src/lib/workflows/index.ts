import { defineSchedule, hourly, registerWorkflows } from "@lovable.dev/workflows-sdk";
import { autoCompleteTours } from "./auto-complete-tours";

const autoCompleteSchedule = defineSchedule({
  id: "auto-complete-tours-hourly",
  workflow: autoCompleteTours,
  cadence: hourly(),
  timeZone: "Asia/Seoul",
  input: {},
  overlapPolicy: "skip",
});

export default registerWorkflows({ workflows: [autoCompleteTours], triggers: [autoCompleteSchedule] });
