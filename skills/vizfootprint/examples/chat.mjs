// One serialized exchange per authorized viewer and conversation.
// model() is a host adapter. A service authenticates the caller on every request.
export function connect(assistant, model, getGrant, { withMeasurements = false } = {}) {
  const grant = getGrant();
  let history = [];
  return async function ask(question) {
    if (!grant || getGrant() !== grant) throw Error('Open a new conversation');
    const retained = history.length > 0 && history.length < 6;
    const turn = withMeasurements
      ? await assistant.prepareWithMeasurements(retained)
      : assistant.prepare(retained);
    // Only the measured path sends values before a tool request.
    const screen = withMeasurements ? { packet: turn.packet, measurements: turn.measurements } : { packet: turn.packet };
    // After compaction we can still keep the last delivered exchange for intent.
    const prior = retained ? history : history.slice(-1).map(({ question, answer }) => ({ question, answer }));
    const results = [];
    const check = () => { if (!turn.current() || getGrant() !== grant) throw Error('Refresh the picture'); };
    const { system, tools, packet } = turn;
    for (let round = 0; round < 4; round++) {
      check();
      const reply = await model({ system, tools, history: prior, question, ...screen, results: [...results] });
      check();
      if (typeof reply.answer === 'string') {
        history = [...prior, { question, ...screen, answer: reply.answer }];
        turn.acknowledge(); // the next request actually includes this packet
        return { answer: reply.answer, packet, results, priorTurns: prior.length };
      }
      const { id, name, args } = reply;
      if (!id || results.some(r => r.id === id) || !tools.some(t => t.name === name)) {
        throw Error('Unexpected tool request');
      }
      const result = await turn.call(name, args);
      check();
      results.push({ id, name, args, result });
    }
    throw Error('Tool limit reached');
  };
}
