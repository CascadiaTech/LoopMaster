import { Client, Connection } from "@temporalio/client";
import { TASK_QUEUE } from "./shared/constants.js";
import {
  goalLoopWorkflow,
  issueFixWorkflow,
  issueWatcherWorkflow,
} from "./workflows/index.js";

async function getClient(): Promise<Client> {
  const address = process.env.TEMPORAL_ADDRESS ?? "localhost:7233";
  const connection = await Connection.connect({ address });
  return new Client({
    connection,
    namespace: process.env.TEMPORAL_NAMESPACE ?? "default",
  });
}

export async function runTemporalClient(command: string, args: string[]): Promise<void> {
  switch (command) {
    case "issue": {
      const projectRoot = args[0];
      const issueNumber = Number(args[1]);
      const force = args.includes("--force");
      if (!projectRoot || !Number.isFinite(issueNumber)) {
        throw new Error("Usage: loopmaster temporal issue <projectRoot> <issueNumber> [--force]");
      }

      const client = await getClient();
      const handle = await client.workflow.start(issueFixWorkflow, {
        taskQueue: TASK_QUEUE,
        workflowId: `issue-fix-${issueNumber}-${Date.now()}`,
        args: [{ projectRoot, issueNumber, force }],
      });

      console.log(`Started issue fix workflow: ${handle.workflowId}`);
      const results = await handle.result();
      console.log(JSON.stringify(results, null, 2));
      break;
    }

    case "goal": {
      const projectRoot = args[0];
      const goal = args.slice(1).join(" ").trim();
      if (!projectRoot || !goal) {
        throw new Error('Usage: loopmaster temporal goal <projectRoot> "<goal text>"');
      }

      const client = await getClient();
      const handle = await client.workflow.start(goalLoopWorkflow, {
        taskQueue: TASK_QUEUE,
        workflowId: `goal-loop-${Date.now()}`,
        args: [{ projectRoot, goal, maxIterations: 5 }],
      });

      console.log(`Started goal loop workflow: ${handle.workflowId}`);
      const result = await handle.result();
      console.log(JSON.stringify(result, null, 2));
      break;
    }

    case "watch": {
      const projectRoot = args[0];
      if (!projectRoot) {
        throw new Error("Usage: loopmaster temporal watch <projectRoot>");
      }

      const client = await getClient();
      const handle = await client.workflow.start(issueWatcherWorkflow, {
        taskQueue: TASK_QUEUE,
        workflowId: `issue-watcher-${projectRoot.replace(/\W+/g, "-")}`,
        args: [{ projectRoot }],
      });

      console.log(`Started issue watcher workflow: ${handle.workflowId}`);
      console.log("Watcher runs indefinitely. Stop it from the Temporal UI or cancel the workflow.");
      break;
    }

    default:
      throw new Error(`Unknown temporal command: ${command}`);
  }
}
