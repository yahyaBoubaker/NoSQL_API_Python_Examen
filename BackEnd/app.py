"""
API REST — Réseau Social
Base de données : Neo4j (orientée graphe)
Framework : Flask + py2neo

=== INSTRUCTIONS ===
1. Ouvrir Neo4j Desktop → créer/démarrer une base
2. Noter le mot de passe (par défaut souvent "neo4j" ou celui que tu as choisi)
3. Adapter NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD ci-dessous si besoin
4. pip install flask flask-cors py2neo
5. python app.py
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from py2neo import Graph, Node, Relationship, NodeMatcher
import uuid

app = Flask(__name__)
CORS(app)

# ============================================================
# CONNEXION NEO4J — À ADAPTER SELON TA CONFIG
# ============================================================
NEO4J_URI = "bolt://127.0.0.1:7687"
NEO4J_USER = "neo4j"
NEO4J_PASSWORD = "12345678"

try:
    graph = Graph(NEO4J_URI, auth=(NEO4J_USER, NEO4J_PASSWORD))
    graph.run("RETURN 1")
    print("✅ Connecté à Neo4j !")
except Exception as e:
    print(f"❌ Erreur de connexion Neo4j : {e}")
    print(f"   Vérifiez que Neo4j Desktop est démarré")
    print(f"   URI: {NEO4J_URI}")
    print(f"   User: {NEO4J_USER}")
    print(f"   Password: {NEO4J_PASSWORD}")
    exit(1)

matcher = NodeMatcher(graph)


# ============================================================
# HELPER : Convertir un Node Neo4j en dict
# ============================================================
def node_to_dict(node):
    """Convertit un nœud Neo4j en dictionnaire Python."""
    if node is None:
        return None
    d = dict(node)
    return d


# ============================================================
# SEED DATA — Insérer des données de démo
# ============================================================
def seed_data():
    """Insère des données de démonstration si la base est vide."""
    count = graph.run("MATCH (u:User) RETURN count(u) AS c").data()[0]["c"]
    if count > 0:
        print(f"ℹ️  Base déjà peuplée ({count} utilisateurs). Seed ignoré.")
        return

    print("📦 Insertion des données de démonstration...")

    # Créer les utilisateurs
    users_data = [
        {"id": "u1", "nom": "Alice Dupont", "email": "alice@example.com", "age": 28, "ville": "Paris"},
        {"id": "u2", "nom": "Bob Martin", "email": "bob@example.com", "age": 32, "ville": "Lyon"},
        {"id": "u3", "nom": "Clara Lefèvre", "email": "clara@example.com", "age": 25, "ville": "Marseille"},
        {"id": "u4", "nom": "David Moreau", "email": "david@example.com", "age": 30, "ville": "Paris"},
        {"id": "u5", "nom": "Emma Bernard", "email": "emma@example.com", "age": 27, "ville": "Lille"},
        {"id": "u6", "nom": "Frank Petit", "email": "frank@example.com", "age": 35, "ville": "Lyon"},
        {"id": "u7", "nom": "Grace Roux", "email": "grace@example.com", "age": 29, "ville": "Paris"},
        {"id": "u8", "nom": "Hugo Lambert", "email": "hugo@example.com", "age": 24, "ville": "Bordeaux"},
    ]

    tx = graph.begin()
    for u in users_data:
        node = Node("User", **u)
        tx.create(node)
    graph.commit(tx)

    # Créer les relations AMI
    friendships = [
        ("u1", "u2"), ("u1", "u3"), ("u1", "u4"),
        ("u2", "u3"), ("u2", "u5"),
        ("u3", "u6"), ("u3", "u7"),
        ("u4", "u5"), ("u4", "u7"),
        ("u5", "u6"),
        ("u6", "u8"),
        ("u7", "u8"),
    ]
    for a, b in friendships:
        graph.run(
            "MATCH (a:User {id: $a}), (b:User {id: $b}) CREATE (a)-[:AMI]->(b)",
            a=a, b=b
        )

    # Créer les relations ABONNE_A
    follows = [
        ("u1", "u5"), ("u1", "u6"),
        ("u2", "u1"), ("u2", "u7"),
        ("u3", "u1"), ("u3", "u2"),
        ("u5", "u3"),
        ("u8", "u1"), ("u8", "u2"),
    ]
    for a, b in follows:
        graph.run(
            "MATCH (a:User {id: $a}), (b:User {id: $b}) CREATE (a)-[:ABONNE_A]->(b)",
            a=a, b=b
        )

    print(f"✅ {len(users_data)} utilisateurs créés")
    print(f"✅ {len(friendships)} amitiés + {len(follows)} abonnements créés")

seed_data()


# ============================================================
# ROUTES CRUD — UTILISATEURS
# ============================================================

@app.route("/users", methods=["POST"])
def create_user():
    """
    CREATE — Créer un nœud User
    Cypher : CREATE (u:User {id: $id, nom: $nom, email: $email, ...}) RETURN u
    """
    data = request.get_json()
    if not data.get("nom") or not data.get("email"):
        return jsonify({"error": "Les champs 'nom' et 'email' sont requis"}), 400

    uid = data.get("id", "u" + str(uuid.uuid4())[:6])
    result = graph.run(
        """
        CREATE (u:User {id: $id, nom: $nom, email: $email, age: $age, ville: $ville})
        RETURN u
        """,
        id=uid,
        nom=data["nom"],
        email=data["email"],
        age=data.get("age", 25),
        ville=data.get("ville", "Paris")
    ).data()

    user = dict(result[0]["u"]) if result else {"id": uid, **data}
    return jsonify({"message": "Utilisateur créé", "user": user}), 201


@app.route("/users", methods=["GET"])
def get_users():
    """
    READ ALL — Lister tous les utilisateurs
    Cypher : MATCH (u:User) RETURN u ORDER BY u.nom
    """
    result = graph.run("MATCH (u:User) RETURN u ORDER BY u.nom").data()
    users = [dict(r["u"]) for r in result]
    return jsonify(users), 200


@app.route("/users/<user_id>", methods=["GET"])
def get_user(user_id):
    """
    READ ONE — Détail d'un utilisateur
    Cypher : MATCH (u:User {id: $id}) RETURN u
    """
    result = graph.run("MATCH (u:User {id: $id}) RETURN u", id=user_id).data()
    if not result:
        return jsonify({"error": "Utilisateur non trouvé"}), 404
    return jsonify(dict(result[0]["u"])), 200


@app.route("/users/<user_id>", methods=["PUT"])
def update_user(user_id):
    """
    UPDATE — Modifier un utilisateur
    Cypher : MATCH (u:User {id: $id}) SET u.nom = $nom, u.email = $email, ... RETURN u
    """
    data = request.get_json()

    # Construire le SET dynamiquement
    set_clauses = []
    params = {"id": user_id}
    for key in ["nom", "email", "age", "ville"]:
        if key in data:
            set_clauses.append(f"u.{key} = ${key}")
            params[key] = data[key]

    if not set_clauses:
        return jsonify({"error": "Aucun champ à modifier"}), 400

    query = f"MATCH (u:User {{id: $id}}) SET {', '.join(set_clauses)} RETURN u"
    result = graph.run(query, **params).data()

    if not result:
        return jsonify({"error": "Utilisateur non trouvé"}), 404
    return jsonify({"message": "Utilisateur mis à jour", "user": dict(result[0]["u"])}), 200


@app.route("/users/<user_id>", methods=["DELETE"])
def delete_user(user_id):
    """
    DELETE — Supprimer un utilisateur et toutes ses relations
    Cypher : MATCH (u:User {id: $id}) DETACH DELETE u
    """
    # Vérifier que l'utilisateur existe
    exists = graph.run("MATCH (u:User {id: $id}) RETURN u", id=user_id).data()
    if not exists:
        return jsonify({"error": "Utilisateur non trouvé"}), 404

    graph.run("MATCH (u:User {id: $id}) DETACH DELETE u", id=user_id)
    return jsonify({"message": "Utilisateur et ses relations supprimés"}), 200


# ============================================================
# ROUTES — RELATIONS
# ============================================================

@app.route("/relations", methods=["GET"])
def get_relations():
    """
    Lister toutes les relations
    Cypher : MATCH (a:User)-[r]->(b:User) RETURN a.id, type(r), b.id, a.nom, b.nom
    """
    result = graph.run("""
        MATCH (a:User)-[r]->(b:User)
        RETURN a.id AS from_id, a.nom AS from_nom,
               type(r) AS type,
               b.id AS to_id, b.nom AS to_nom
    """).data()

    relations = [{
        "from_id": r["from_id"],
        "from": r["from_nom"],
        "type": r["type"],
        "to_id": r["to_id"],
        "to": r["to_nom"]
    } for r in result]

    return jsonify(relations), 200


@app.route("/relations", methods=["POST"])
def add_relation():
    """
    Ajouter une relation AMI ou ABONNE_A
    Cypher : MATCH (a:User {id:$from}), (b:User {id:$to}) CREATE (a)-[:AMI]->(b)
    """
    data = request.get_json()
    from_id = data.get("from_id")
    to_id = data.get("to_id")
    rel_type = data.get("type", "AMI")

    if rel_type not in ("AMI", "ABONNE_A"):
        return jsonify({"error": "Type invalide (AMI ou ABONNE_A)"}), 400

    if from_id == to_id:
        return jsonify({"error": "Auto-relation impossible"}), 400

    # Vérifier doublon
    existing = graph.run(f"""
        MATCH (a:User {{id: $from_id}})-[r:{rel_type}]->(b:User {{id: $to_id}})
        RETURN r
    """, from_id=from_id, to_id=to_id).data()

    if existing:
        return jsonify({"error": "Cette relation existe déjà"}), 400

    result = graph.run(f"""
        MATCH (a:User {{id: $from_id}}), (b:User {{id: $to_id}})
        CREATE (a)-[r:{rel_type}]->(b)
        RETURN type(r) AS type
    """, from_id=from_id, to_id=to_id).data()

    if not result:
        return jsonify({"error": "Un ou les deux utilisateurs n'existent pas"}), 400

    return jsonify({"message": f"Relation {rel_type} créée entre {from_id} et {to_id}"}), 201


@app.route("/relations", methods=["DELETE"])
def remove_relation():
    """
    Supprimer une relation
    Cypher : MATCH (a:User {id:$from})-[r:AMI]->(b:User {id:$to}) DELETE r
    """
    data = request.get_json()
    from_id = data.get("from_id")
    to_id = data.get("to_id")
    rel_type = data.get("type", "AMI")

    result = graph.run(f"""
        MATCH (a:User {{id: $from_id}})-[r:{rel_type}]->(b:User {{id: $to_id}})
        DELETE r
        RETURN count(r) AS deleted
    """, from_id=from_id, to_id=to_id).data()

    if not result or result[0]["deleted"] == 0:
        return jsonify({"error": "Relation non trouvée"}), 404

    return jsonify({"message": "Relation supprimée"}), 200


@app.route("/users/<user_id>/friends", methods=["GET"])
def get_friends(user_id):
    """
    Amis d'un utilisateur (relation AMI bidirectionnelle)
    Cypher : MATCH (u:User {id: $id})-[:AMI]-(ami:User) RETURN ami
    """
    result = graph.run("""
        MATCH (u:User {id: $id})-[:AMI]-(ami:User)
        RETURN DISTINCT ami
    """, id=user_id).data()

    friends = [dict(r["ami"]) for r in result]
    return jsonify(friends), 200


@app.route("/users/<user_id>/followers", methods=["GET"])
def get_followers(user_id):
    """
    Abonnés (qui suit cet utilisateur)
    Cypher : MATCH (follower:User)-[:ABONNE_A]->(u:User {id: $id}) RETURN follower
    """
    result = graph.run("""
        MATCH (follower:User)-[:ABONNE_A]->(u:User {id: $id})
        RETURN follower
    """, id=user_id).data()

    return jsonify([dict(r["follower"]) for r in result]), 200


@app.route("/users/<user_id>/following", methods=["GET"])
def get_following(user_id):
    """
    Abonnements (qui cet utilisateur suit)
    Cypher : MATCH (u:User {id: $id})-[:ABONNE_A]->(target:User) RETURN target
    """
    result = graph.run("""
        MATCH (u:User {id: $id})-[:ABONNE_A]->(target:User)
        RETURN target
    """, id=user_id).data()

    return jsonify([dict(r["target"]) for r in result]), 200


# ============================================================
# ROUTES — REQUÊTES AVANCÉES
# ============================================================

@app.route("/advanced/suggestions/<user_id>", methods=["GET"])
def friend_suggestions(user_id):
    """
    REQUÊTE AVANCÉE 1 : Parcours de relations — Suggestions d'amis
    Trouve les amis d'amis qui ne sont pas encore amis directs.

    Cypher :
        MATCH (u:User {id: $id})-[:AMI]-(ami)-[:AMI]-(suggestion)
        WHERE suggestion <> u
        AND NOT (u)-[:AMI]-(suggestion)
        RETURN DISTINCT suggestion
    """
    result = graph.run("""
        MATCH (u:User {id: $id})-[:AMI]-(ami)-[:AMI]-(suggestion:User)
        WHERE suggestion <> u
        AND NOT (u)-[:AMI]-(suggestion)
        RETURN DISTINCT suggestion
    """, id=user_id).data()

    suggestions = [dict(r["suggestion"]) for r in result]
    return jsonify({
        "user_id": user_id,
        "cypher": "MATCH (u)-[:AMI]-(ami)-[:AMI]-(s) WHERE s<>u AND NOT (u)-[:AMI]-(s) RETURN DISTINCT s",
        "suggestions": suggestions
    }), 200


@app.route("/advanced/most-connected", methods=["GET"])
def most_connected():
    """
    REQUÊTE AVANCÉE 2 : Analyse de relations — Utilisateurs les plus connectés
    Compte le nombre total de relations par utilisateur.

    Cypher :
        MATCH (u:User)-[r]-()
        RETURN u, count(r) AS nb_relations
        ORDER BY nb_relations DESC
        LIMIT 5
    """
    result = graph.run("""
        MATCH (u:User)-[r]-()
        RETURN u, count(r) AS nb_relations
        ORDER BY nb_relations DESC
        LIMIT 5
    """).data()

    users = []
    for r in result:
        user = dict(r["u"])
        user["nb_relations"] = r["nb_relations"]
        users.append(user)

    return jsonify({
        "cypher": "MATCH (u:User)-[r]-() RETURN u, count(r) AS nb_relations ORDER BY nb_relations DESC LIMIT 5",
        "users": users
    }), 200


@app.route("/advanced/shortest-path/<from_id>/<to_id>", methods=["GET"])
def shortest_path(from_id, to_id):
    """
    REQUÊTE AVANCÉE 3 : Chemin dans le graphe — Plus court chemin
    Trouve le chemin le plus court entre deux utilisateurs via les amitiés.

    Cypher :
        MATCH path = shortestPath(
            (a:User {id: $from})-[:AMI*]-(b:User {id: $to})
        )
        RETURN path
    """
    result = graph.run("""
        MATCH path = shortestPath(
            (a:User {id: $from_id})-[:AMI*]-(b:User {id: $to_id})
        )
        RETURN [n IN nodes(path) | properties(n)] AS nodes,
               length(path) AS len
    """, from_id=from_id, to_id=to_id).data()

    if not result:
        return jsonify({"error": "Aucun chemin trouvé", "from": from_id, "to": to_id}), 404

    return jsonify({
        "from": from_id,
        "to": to_id,
        "cypher": "MATCH path = shortestPath((a)-[:AMI*]-(b)) RETURN path",
        "path": result[0]["nodes"],
        "length": result[0]["len"]
    }), 200


# ============================================================
# LANCEMENT
# ============================================================
if __name__ == "__main__":
    print("\n" + "=" * 60)
    print("🚀 API démarrée sur http://localhost:5000")
    print("=" * 60)
    print("\n📋 Endpoints CRUD :")
    print("   POST   /users                          — Créer")
    print("   GET    /users                           — Lister")
    print("   GET    /users/<id>                      — Détail")
    print("   PUT    /users/<id>                      — Modifier")
    print("   DELETE /users/<id>                      — Supprimer")
    print("\n📋 Relations :")
    print("   GET    /relations                       — Toutes")
    print("   POST   /relations                       — Ajouter")
    print("   DELETE /relations                       — Supprimer")
    print("   GET    /users/<id>/friends               — Amis")
    print("   GET    /users/<id>/followers              — Abonnés")
    print("\n📋 Requêtes avancées :")
    print("   GET    /advanced/suggestions/<id>        — Suggestions d'amis")
    print("   GET    /advanced/most-connected          — Plus connectés")
    print("   GET    /advanced/shortest-path/<a>/<b>   — Plus court chemin")
    print()
    app.run(debug=True, port=5000)
