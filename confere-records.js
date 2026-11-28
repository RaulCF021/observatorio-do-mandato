// Somente o arquivo da Casa fornece o objeto, a identificação e a posição da ficha.
const ConfereRecords = (() => {
  function normal(value) {
    return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  function reference(value) {
    const match = normal(value).match(/^([a-z]{1,8})\s*(\d+)\s*\/\s*(\d{4})$/);
    return match ? match[1] + Number(match[2]) + "/" + match[3] : "";
  }

  async function catalog(house) {
    if (house === "senado") {
      const data = await archiveFile("senado");
      return {members:data.members, decisions:data.votes.map(v => ({
        id:String(v.id), date:v.date, code:v.title || "", description:v.subject || "",
        session:v.session, secret:v.secret, rows:v.rolls
      }))};
    }
    if (house !== "camara") throw Error("Escolha Câmara ou Senado.");
    const [index, data] = await Promise.all([archiveFile("atlas"), archiveFile("mandatos")]);
    return {members:data.members, decisions:index.choices.map(v => ({
      id:String(v.id), date:v.date, code:v.code || "", description:v.subject || ""
    }))};
  }

  async function rowsFor(house, decision) {
    if (house === "senado") return decision.secret ? [] : decision.rows;
    const bucket = parseInt(decision.id, 10) % 64;
    const rows = (await archiveFile("votos-" + bucket))[decision.id];
    if (!rows) throw Error("Os votos desta decisão não estão disponíveis na edição.");
    return rows;
  }

  async function search({house, person, proposal}) {
    const term = reference(proposal);
    const names = normal(person).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
    if (!term || !names.length) return {house, members:[], decisions:[]};
    const data = await catalog(house);
    const decisions = data.decisions.filter(d => d.code.split(",").some(label => reference(label) === term));
    const people = new Map();
    function add(id, name) {
      const tokens = normal(name).split(/[^a-z0-9]+/);
      if (names.every(token => tokens.includes(token))) people.set(String(id), {id:String(id), name});
    }
    for (const p of data.members) add(p.id, p.name);
    // A composição atual pode ter mudado desde a votação.
    for (const d of decisions) {
      for (const [id,name] of await rowsFor(house,d)) add(id,name);
    }
    return {house, members:[...people.values()].sort((a,b) => a.name.localeCompare(b.name,"pt-BR")),
      decisions:decisions.map(({id,date,code,description}) => ({id,date,code,description}))};
  }

  async function get({house, decision, member}) {
    const data = await catalog(house);
    const d = data.decisions.find(item => item.id === String(decision));
    if (!d || !/^\d+$/.test(String(member))) return null;
    const rows = (await rowsFor(house,d)).filter(row => String(row[0]) === String(member));
    const person = rows[0]?.[1] || data.members.find(p => String(p.id) === String(member))?.name;
    if (!person) return null;
    const positions = [...new Set(rows.map(row => row[house === "senado" ? 3 : 4]).filter(Boolean))];
    let status = "missing";
    if (d.secret) status = "secret";
    else if (positions.length > 1) status = "conflict";
    else if (positions.length === 1) status = ["sim","nao","abstencao"].includes(normal(positions[0])) ? "recorded" : "other";
    const source = house === "senado"
      ? "https://legis.senado.leg.br/dadosabertos/votacao?codigoSessao=" + encodeURIComponent(d.session)
      : "https://dadosabertos.camara.leg.br/api/v2/votacoes/" + encodeURIComponent(d.id);
    return {house, id:d.id, date:d.date, code:d.code, description:d.description, person, member:String(member),
      vote:positions.length === 1 ? positions[0] : "", status, source,
      voteSource:house === "camara" ? source + "/votos" : source};
  }

  return {search,get};
})();
