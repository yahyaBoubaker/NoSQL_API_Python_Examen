import { useState, useEffect, useCallback, useRef } from "react";

import { S } from "./styles";

const API = "http://localhost:5000";

const COLORS = {
  AMI: "#3b82f6",
  ABONNE_A: "#f59e0b",
};

const NODE_COLORS = ["#6366f1", "#ec4899", "#14b8a6", "#f97316", "#8b5cf6", "#06b6d4", "#e11d48", "#84cc16"];

// ============================================================
// API
// ============================================================
async function apiFetch(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    throw new Error(data?.error || `Erreur API (${res.status})`);
  }

  return data;
}

// ============================================================
// COMPOSANT GRAPHE SVG
// ============================================================
function GraphView({ users, relations, selectedUser, highlightIds, highlightEdges, onSelectUser }) {
  const W = 700, H = 420;
  const positions = useRef({});

  useEffect(() => {
    const cx = W / 2, cy = H / 2, r = 145;
    const next = {};
    users.forEach((u, i) => {
      const a = (Math.PI * 2 * i) / Math.max(users.length, 1);
      next[u.id] = { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
    });
    positions.current = next;
  }, [users]);

  const isHighlightedEdge = (a, b, type) =>
    highlightEdges.some(
      (e) =>
        ((e.from === a && e.to === b) || (e.from === b && e.to === a)) &&
        e.type === type
    );

  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={S.graph}>
      <defs>
        <marker id="arrowAmi" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill={COLORS.AMI} />
        </marker>
        <marker id="arrowAbonne" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill={COLORS.ABONNE_A} />
        </marker>
      </defs>

      {relations.map((r, i) => {
        const p1 = positions.current[r.from_id];
        const p2 = positions.current[r.to_id];
        if (!p1 || !p2) return null;

        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const off = 24;
        const x1 = p1.x + (dx / len) * off;
        const y1 = p1.y + (dy / len) * off;
        const x2 = p2.x - (dx / len) * off;
        const y2 = p2.y - (dy / len) * off;

        const hl = isHighlightedEdge(r.from_id, r.to_id, r.type);
        const dimmed = highlightEdges.length > 0 && !hl;

        return (
          <g key={`${r.from_id}-${r.to_id}-${r.type}-${i}`}>
            <line
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={COLORS[r.type]}
              strokeWidth={hl ? 4 : 2}
              strokeDasharray={r.type === "ABONNE_A" ? "6,3" : undefined}
              markerEnd={r.type === "ABONNE_A" ? "url(#arrowAbonne)" : "url(#arrowAmi)"}
              opacity={dimmed ? 0.18 : 0.9}
            />
          </g>
        );
      })}

      {users.map((u, i) => {
        const p = positions.current[u.id];
        if (!p) return null;

        const isSel = u.id === selectedUser;
        const isHL = highlightIds.includes(u.id);
        const dimmed = highlightIds.length > 0 && !isSel && !isHL;
        const color = NODE_COLORS[i % NODE_COLORS.length];

        return (
          <g key={u.id} onClick={() => onSelectUser(u.id)} style={{ cursor: "pointer" }}>
            <circle
              cx={p.x}
              cy={p.y}
              r={isSel ? 26 : 22}
              fill={isSel ? "#0f172a" : color}
              stroke={isSel ? "#fff" : isHL ? "#34d399" : "#1e293b"}
              strokeWidth={isSel || isHL ? 3 : 1.5}
              opacity={dimmed ? 0.3 : 1}
            />
            <text
              x={p.x}
              y={p.y + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="#fff"
              fontSize="10"
              fontWeight="700"
              fontFamily="sans-serif"
              opacity={dimmed ? 0.3 : 1}
            >
              {u.nom.split(" ")[0][0]}
              {u.nom.split(" ").slice(-1)[0]?.[0] || ""}
            </text>
            <text
              x={p.x}
              y={p.y + 32}
              textAnchor="middle"
              fill={dimmed ? "#475569" : "#94a3b8"}
              fontSize="9"
              fontFamily="sans-serif"
            >
              {u.nom.split(" ")[0]}
            </text>
          </g>
        );
      })}

      <g transform={`translate(12, ${H - 40})`}>
        <line x1="0" y1="0" x2="20" y2="0" stroke="#3b82f6" strokeWidth="2" />
        <text x="25" y="4" fill="#94a3b8" fontSize="9" fontFamily="sans-serif">AMI</text>
        <line x1="70" y1="0" x2="90" y2="0" stroke="#f59e0b" strokeWidth="2" strokeDasharray="6,3" />
        <text x="95" y="4" fill="#94a3b8" fontSize="9" fontFamily="sans-serif">ABONNE_A</text>
      </g>
    </svg>
  );
}

// ============================================================
// COMPOSANT PRINCIPAL
// ============================================================
export default function App() {
  const [users, setUsers] = useState([]);
  const [relations, setRelations] = useState([]);
  const [view, setView] = useState("graph"); // graph | users | form | advanced
  const [selectedUser, setSelectedUser] = useState("");
  const [editingUser, setEditingUser] = useState(null);
  const [toast, setToast] = useState(null);
  const [advResult, setAdvResult] = useState(null);
  const [highlightIds, setHighlightIds] = useState([]);
  const [highlightEdges, setHighlightEdges] = useState([]);
  const [pathFrom, setPathFrom] = useState("u1");
  const [pathTo, setPathTo] = useState("u8");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const showToast = (msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [usersData, relationsData] = await Promise.all([
        apiFetch("/users"),
        apiFetch("/relations"),
      ]);
      setUsers(usersData);
      setRelations(relationsData);

      if (!selectedUser && usersData.length > 0) {
        setSelectedUser(usersData[0].id);
      }
    } catch (e) {
      setError(e.message);
      showToast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [selectedUser]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const clearAdvanced = () => {
    setAdvResult(null);
    setHighlightIds([]);
    setHighlightEdges([]);
  };

  const handleSelectUser = (id) => {
    setSelectedUser(id);
    clearAdvanced();
  };

  const createUser = async (data) => {
    try {
      const res = await apiFetch("/users", {
        method: "POST",
        body: JSON.stringify(data),
      });

      setUsers((prev) =>
        [...prev, res.user].sort((a, b) => a.nom.localeCompare(b.nom))
      );
      showToast("Utilisateur créé");
      setView("users");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const updateUser = async (id, data) => {
    try {
      const res = await apiFetch(`/users/${id}`, {
        method: "PUT",
        body: JSON.stringify(data),
      });

      setUsers((prev) =>
        prev
          .map((u) => (u.id === id ? res.user : u))
          .sort((a, b) => a.nom.localeCompare(b.nom))
      );

      showToast("Utilisateur mis à jour");
      setView("users");
      setEditingUser(null);
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const deleteUser = async (id) => {
    if (!window.confirm("Supprimer cet utilisateur ?")) return;

    try {
      await apiFetch(`/users/${id}`, { method: "DELETE" });
      setUsers((prev) => prev.filter((u) => u.id !== id));
      setRelations((prev) => prev.filter((r) => r.from_id !== id && r.to_id !== id));

      if (selectedUser === id) setSelectedUser("");
      showToast("Utilisateur supprimé");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const addRelation = async ({ from_id, to_id, type }) => {
    try {
      await apiFetch("/relations", {
        method: "POST",
        body: JSON.stringify({ from_id, to_id, type }),
      });
      await refresh();
      showToast("Relation ajoutée");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const removeRelation = async ({ from_id, to_id, type }) => {
    try {
      await apiFetch("/relations", {
        method: "DELETE",
        body: JSON.stringify({ from_id, to_id, type }),
      });
      await refresh();
      showToast("Relation supprimée");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const runSuggestions = async () => {
    if (!selectedUser) {
      showToast("Sélectionnez un utilisateur d'abord", "error");
      return;
    }

    try {
      const res = await apiFetch(`/advanced/suggestions/${selectedUser}`);
      const user = users.find((u) => u.id === selectedUser);

      setAdvResult({
        title: "Suggestions d'amis (amis d'amis)",
        cypher: res.cypher,
        desc: `Suggestions pour ${user?.nom || selectedUser}.`,
        data: res.suggestions || [],
      });
      setHighlightIds([selectedUser, ...(res.suggestions || []).map((x) => x.id)]);
      setHighlightEdges([]);
      setView("advanced");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const runMostConnected = async () => {
    try {
      const res = await apiFetch("/advanced/most-connected");
      setAdvResult({
        title: "Utilisateurs les plus connectés",
        cypher: res.cypher,
        desc: "Top 5 des utilisateurs ayant le plus de relations.",
        data: res.users || [],
      });
      setHighlightIds((res.users || []).map((u) => u.id));
      setHighlightEdges([]);
      setView("advanced");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const runShortestPath = async () => {
    if (!pathFrom || !pathTo) {
      showToast("Choisissez deux utilisateurs", "error");
      return;
    }

    try {
      const res = await apiFetch(`/advanced/shortest-path/${pathFrom}/${pathTo}`);
      const path = res.path || [];
      const edges = [];

      for (let i = 0; i < path.length - 1; i++) {
        edges.push({ from: path[i].id, to: path[i + 1].id, type: "AMI" });
        edges.push({ from: path[i + 1].id, to: path[i].id, type: "AMI" });
      }

      setAdvResult({
        title: `Plus court chemin : ${pathFrom} → ${pathTo}`,
        cypher: res.cypher,
        desc: `Chemin trouvé en ${res.length} étape(s).`,
        data: path,
      });
      setHighlightIds(path.map((u) => u.id));
      setHighlightEdges(edges);
      setView("advanced");
    } catch (e) {
      setAdvResult({
        title: `Plus court chemin : ${pathFrom} → ${pathTo}`,
        cypher: "MATCH path = shortestPath((a)-[:AMI*]-(b)) RETURN path",
        desc: "Aucun chemin trouvé.",
        data: [],
      });
      setHighlightIds([]);
      setHighlightEdges([]);
      setView("advanced");
      showToast(e.message, "error");
    }
  };

  const selUser = users.find((u) => u.id === selectedUser);

  return (
    <div style={S.app}>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=JetBrains+Mono:wght@400&display=swap');*{box-sizing:border-box;margin:0}`}</style>

      {toast && (
        <div style={{ ...S.toast, background: toast.type === "error" ? "#dc2626" : "#059669" }}>
          {toast.msg}
        </div>
      )}

      <header style={S.header}>
        <div>
          <h1 style={S.title}>Réseau social — Neo4j</h1>
          <p style={S.sub}>Frontend React connecté à l'API Flask</p>
        </div>

        <div style={S.headerBtns}>
          <button style={S.btnGhost} onClick={() => { setView("graph"); clearAdvanced(); }}>Graphe</button>
          <button style={S.btnGhost} onClick={() => { setView("users"); clearAdvanced(); }}>Utilisateurs</button>
          <button style={S.btnPrimary} onClick={() => { setEditingUser(null); setView("form"); clearAdvanced(); }}>
            + Ajouter
          </button>
        </div>
      </header>

      <main style={S.main}>
        <aside style={S.sidebar}>
          <div style={S.card}>
            <h3 style={S.cardTitle}>Infos</h3>
            <div style={S.meta}><strong>Users :</strong> {users.length}</div>
            <div style={S.meta}><strong>Relations :</strong> {relations.length}</div>
            <div style={S.meta}><strong>API :</strong> {API}</div>
          </div>

          <div style={S.card}>
            <h3 style={S.cardTitle}>Utilisateur sélectionné</h3>
            {selUser ? (
              <div style={{ display: "grid", gap: 8 }}>
                <div><strong>{selUser.nom}</strong></div>
                <div style={S.meta}>{selUser.email}</div>
                <div style={S.meta}>{selUser.age} ans — {selUser.ville}</div>
                <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  <button
                    style={S.btnGhost}
                    onClick={() => {
                      setEditingUser(selUser);
                      setView("form");
                    }}
                  >
                    Modifier
                  </button>
                  <button style={S.btnDanger} onClick={() => deleteUser(selUser.id)}>
                    Supprimer
                  </button>
                </div>
              </div>
            ) : (
              <p style={S.meta}>Clique sur un nœud du graphe ou une ligne utilisateur.</p>
            )}
          </div>

          <div style={S.card}>
            <h3 style={S.cardTitle}>Requêtes avancées</h3>

            <div style={{ display: "grid", gap: 10 }}>
              <button style={S.btnAdv} onClick={runSuggestions}>Suggestions</button>
              <button style={S.btnAdv} onClick={runMostConnected}>Analyse relations</button>

              <div style={{ display: "grid", gap: 8 }}>
                <select style={S.input} value={pathFrom} onChange={(e) => setPathFrom(e.target.value)}>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.id} — {u.nom}</option>)}
                </select>
                <select style={S.input} value={pathTo} onChange={(e) => setPathTo(e.target.value)}>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.id} — {u.nom}</option>)}
                </select>
                <button style={{ ...S.btnAdv, background: "#7c3aed" }} onClick={runShortestPath}>
                  Chemin
                </button>
              </div>
            </div>
          </div>
        </aside>

        <section style={S.content}>
          {loading ? (
            <div style={S.card}>Chargement...</div>
          ) : error ? (
            <div style={S.card}>
              <h3 style={{ color: "#dc2626", marginBottom: 8 }}>Erreur</h3>
              <p style={S.meta}>{error}</p>
            </div>
          ) : view === "graph" || view === "advanced" ? (
            <div style={S.card}>
              <div style={S.sectionHead}>
                <h2 style={S.sectionTitle}>Visualisation du graphe</h2>
                <span style={S.badge}>{users.length} nœuds</span>
              </div>

              <GraphView
                users={users}
                relations={relations}
                selectedUser={selectedUser}
                highlightIds={highlightIds}
                highlightEdges={highlightEdges}
                onSelectUser={handleSelectUser}
              />

              {advResult && (
                <div style={S.advResult}>
                  <h3 style={{ margin: "0 0 4px", color: "#0f172a" }}>{advResult.title}</h3>
                  <p style={{ color: "#64748b", fontSize: 14, margin: "0 0 12px" }}>{advResult.desc}</p>

                  <div style={S.cypherBox}>
                    <span style={{ color: "#94a3b8", fontSize: 11, fontWeight: 600 }}>CYPHER</span>
                    <pre style={{ margin: "4px 0 0", fontSize: 12, color: "#e2e8f0", whiteSpace: "pre-wrap" }}>
                      {advResult.cypher}
                    </pre>
                  </div>

                  {advResult.data?.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
                      {advResult.data.map((u, i) => (
                        <div key={u.id || i} style={S.resultChip}>
                          <strong>{u.nom}</strong> <span style={{ color: "#64748b" }}>{u.ville}</span>
                          {u.nb_relations != null && <span style={S.countBadge}>{u.nb_relations} rel.</span>}
                        </div>
                      ))}
                    </div>
                  )}

                  <details style={{ marginTop: 16 }}>
                    <summary style={{ cursor: "pointer", color: "#3b82f6", fontSize: 13 }}>JSON brut</summary>
                    <pre style={S.json}>{JSON.stringify(advResult.data, null, 2)}</pre>
                  </details>
                </div>
              )}
            </div>
          ) : view === "users" ? (
            <div style={S.card}>
              <div style={S.sectionHead}>
                <h2 style={S.sectionTitle}>Liste des utilisateurs</h2>
                <span style={S.badge}>{users.length} utilisateurs</span>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={S.table}>
                  <thead>
                    <tr>
                      <th style={S.th}>ID</th>
                      <th style={S.th}>Nom</th>
                      <th style={S.th}>Email</th>
                      <th style={S.th}>Âge</th>
                      <th style={S.th}>Ville</th>
                      <th style={S.th}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} style={selectedUser === u.id ? { background: "#eff6ff" } : undefined}>
                        <td style={S.td}>{u.id}</td>
                        <td style={S.td}>{u.nom}</td>
                        <td style={S.td}>{u.email}</td>
                        <td style={S.td}>{u.age}</td>
                        <td style={S.td}>{u.ville}</td>
                        <td style={S.td}>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button style={S.btnGhost} onClick={() => { setSelectedUser(u.id); setView("graph"); }}>
                              Voir
                            </button>
                            <button style={S.btnGhost} onClick={() => { setEditingUser(u); setView("form"); }}>
                              Modifier
                            </button>
                            <button style={S.btnDanger} onClick={() => deleteUser(u.id)}>
                              Supprimer
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div style={S.card}>
              <div style={S.sectionHead}>
                <h2 style={S.sectionTitle}>{editingUser ? "Modifier un utilisateur" : "Ajouter un utilisateur"}</h2>
              </div>

              <UserForm
                user={editingUser}
                users={users}
                relations={relations}
                onSubmit={(data) => editingUser ? updateUser(editingUser.id, data) : createUser(data)}
                onCancel={() => {
                  setEditingUser(null);
                  setView("users");
                }}
                onAddRelation={addRelation}
                onRemoveRelation={removeRelation}
              />
            </div>
          )}
        </section>
      </main>

      <footer style={S.footer}>Projet NoSQL — Neo4j + Flask + React — 2026</footer>
    </div>
  );
}

// ============================================================
// FORMULAIRE
// ============================================================
function UserForm({ user, users, relations, onSubmit, onCancel, onAddRelation, onRemoveRelation }) {
  const [nom, setNom] = useState(user?.nom || "");
  const [email, setEmail] = useState(user?.email || "");
  const [age, setAge] = useState(user?.age || 25);
  const [ville, setVille] = useState(user?.ville || "");
  const [relTo, setRelTo] = useState("");
  const [relType, setRelType] = useState("AMI");

  const userRelations = user ? relations.filter((r) => r.from_id === user.id || r.to_id === user.id) : [];

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      nom,
      email,
      age: Number(age),
      ville,
    });
  };

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <form onSubmit={handleSubmit} style={S.form}>
        <div style={S.formGrid}>
          <div>
            <label style={S.label}>Nom</label>
            <input style={S.input} value={nom} onChange={(e) => setNom(e.target.value)} required />
          </div>

          <div>
            <label style={S.label}>Email</label>
            <input style={S.input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>

          <div>
            <label style={S.label}>Âge</label>
            <input style={S.input} type="number" value={age} onChange={(e) => setAge(e.target.value)} />
          </div>

          <div>
            <label style={S.label}>Ville</label>
            <input style={S.input} value={ville} onChange={(e) => setVille(e.target.value)} />
          </div>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button type="submit" style={S.btnPrimary}>
            {user ? "Enregistrer" : "Créer"}
          </button>
          <button type="button" style={S.btnGhost} onClick={onCancel}>
            Annuler
          </button>
        </div>
      </form>

      {user && (
        <div style={{ display: "grid", gap: 14 }}>
          <div>
            <h3 style={S.cardTitle}>Relations de {user.nom}</h3>

            {userRelations.length === 0 ? (
              <p style={S.meta}>Aucune relation</p>
            ) : (
              <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                {userRelations.map((r, i) => {
                  const otherId = r.from_id === user.id ? r.to_id : r.from_id;
                  const other = users.find((u) => u.id === otherId);

                  return (
                    <div key={`${r.from_id}-${r.to_id}-${r.type}-${i}`} style={S.relRow}>
                      <span>
                        <strong>{r.type}</strong> avec {other?.nom || otherId}
                      </span>
                      <button
                        style={S.btnDangerMini}
                        onClick={() =>
                          onRemoveRelation({
                            from_id: r.from_id,
                            to_id: r.to_id,
                            type: r.type,
                          })
                        }
                      >
                        Retirer
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h3 style={S.cardTitle}>Ajouter une relation</h3>
            <div style={S.formGrid}>
              <div>
                <label style={S.label}>Vers</label>
                <select style={S.input} value={relTo} onChange={(e) => setRelTo(e.target.value)}>
                  <option value="">Choisir un utilisateur</option>
                  {users
                    .filter((u) => u.id !== user.id)
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.id} — {u.nom}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label style={S.label}>Type</label>
                <select style={S.input} value={relType} onChange={(e) => setRelType(e.target.value)}>
                  <option value="AMI">AMI</option>
                  <option value="ABONNE_A">ABONNE_A</option>
                </select>
              </div>
            </div>

            <button
              style={{ ...S.btnPrimary, marginTop: 10 }}
              onClick={() => {
                if (!relTo) return;
                onAddRelation({ from_id: user.id, to_id: relTo, type: relType });
                setRelTo("");
                setRelType("AMI");
              }}
            >
              Ajouter la relation
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

