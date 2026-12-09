import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewReasons } from "../../supabase/functions/_shared/authorReviewRules.ts";

const good = {
  profession: "Практичний психолог",
  education: "КНУ ім. Шевченка, магістр психології",
  experience: "3–5 років",
  plan: "Програма на 3 тижні про зниження тривоги та медитації для сну",
};

test("a psychologist with a full application is approved", () => {
  assert.deepEqual(reviewReasons(good), []);
  assert.deepEqual(reviewReasons({ ...good, profession: "ПСИХОТЕРАПЕВТ (КПТ)" }), []);
});

test("no application → the owner decides", () => {
  assert.equal(reviewReasons(null).length, 1);
});

test("a profession outside the list → the owner decides", () => {
  assert.match(reviewReasons({ ...good, profession: "Коуч" }).join(), /Коуч/);
});

test("short experience, education or plan → the owner decides", () => {
  assert.match(reviewReasons({ ...good, experience: "До 1 року" }).join(), /До 1 року/);
  assert.equal(reviewReasons({ ...good, education: "ВНЗ" }).length, 1);
  assert.equal(reviewReasons({ ...good, plan: "медитації" }).length, 1);
});

test("promises of a cure or medicines → the owner reads it", () => {
  assert.match(reviewReasons({ ...good, plan: "Курс, який гарантовано вилікує депресію без ліків" }).join(), /гарант/);
  assert.match(reviewReasons({ ...good, plan: "Розповім, які препарати допомагають від тривоги" }).join(), /препарат/);
});
