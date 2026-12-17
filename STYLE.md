# Writing style

Write for a busy person who has never used GitHub or read a manual. `npm run lint:content` checks some of these rules.

## Rules

- Second person, active voice. Sentences of 20 words or fewer as a rule.
- No preamble. Start with what the reader needs.
- One idea per paragraph. Three lines at most.
- UK spelling. Numbers as digits. Times as "9:00".
- Exact on-screen labels in **bold**, copied from the app. Say "Select **Send**", not "click the send button".
- Say the outcome, then the step: "To ask for time off, select **Request leave**."
- Say who, where and when for anything that happens next (who is emailed, where it shows).
- Use the people in the demo cast. Never a real name, email or NHS number.
- Every how-to is tested by following it against the demo apps.

## Banned phrases

The linter rejects these, in any case:

it is important to note, please note, simply, just click, in order to, leverage, seamless, robust, delve, navigate to, utilise, a variety of.

Say "use", not "utilise". Say "go to", not "navigate to". Cut "simply" and "just".

## How-to page

Aim for under 300 words of prose (warning at 300, error at 400).

1. Title as an action: "Request leave".
2. Role chips, then one sentence on when you would do this.
3. **Before you start** (only if something has to be true first).
4. Numbered steps, one action each. Add a screenshot after any step that changes the screen, with a highlight on the control.
5. **What happens next**: who is emailed, where it shows, what changes in the other app.
6. **If something goes wrong**: the exact on-screen message, then what to do.
7. Links: the rule that explains the numbers, then related tasks.

## Rules page

1. **In short**: two or three sentences.
2. **A worked example**: one fictional person, real numbers, as a timeline or table. Name them only if a picture on the page shows that cast member, so the text and the pictures agree; otherwise use an unnamed person ("a receptionist on 37.5 hours", "someone").
3. **Variations**: edge cases as short questions and answers ("What if their hours change in June?").
4. **Where you will see this**: a screenshot of the statement, summary or report line.
5. Source footnote: the requirement IDs and app commits checked against.

## Naming buttons and fields

- Bold the label exactly as shown, including capitals: **Request leave**.
- Name the control type only if the label is unclear: "the **Start date** box".
- Menu paths use the › character between bold labels: **Time off** › **My leave**.

## A good step and a bad step

Good (outcome first, one action, exact label):

> To send the request, select **Submit request**. Your line manager gets an email.

Bad (preamble, vague, two actions, banned phrase):

> It is important to note that you should simply navigate to the form in order to fill it in and then click the button to submit it.
