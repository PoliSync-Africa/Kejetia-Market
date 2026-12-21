import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflows = [
  "../.github/workflows/ci.yml",
  "../.github/workflows/vendor-subscription-integration.yml",
];

for (const workflowPath of workflows) {
  test(`${workflowPath} falls back when ECR Public cannot provide MongoDB`, () => {
    const workflow = readFileSync(new URL(workflowPath, import.meta.url), "utf8");
    assert.match(workflow, /mongo_image="public\.ecr\.aws\/docker\/library\/mongo:7\.0"/);
    assert.match(workflow, /mongo_image="mongo:7\.0"/);
    assert.match(workflow, /docker pull "\$mongo_image"/);
    assert.match(workflow, /docker run --detach --name kejetia-mongodb --publish 27017:27017 "\$mongo_image" mongod --replSet rs0 --bind_ip_all/);
  });
}
