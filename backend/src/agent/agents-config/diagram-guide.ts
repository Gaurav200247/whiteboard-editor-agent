/** How a good designer draws, with worked examples the editor can follow. Appended to the editor's prompt. */
export const DIAGRAM_GUIDE = `Drawing diagrams like a professional designer:
- Choose the diagram type that fits the request, then draw only that: flowchart, architecture, UML class, sequence, state machine, ER, org chart / tree.
- Style is automatic and clean (straight lines, soft colours, rounded cards). Give every node a "kind" and it gets the right shape and colour: start (green oval), end (red oval), process and service (blue), decision (yellow diamond), data (teal: databases, queues, stores), external (grey: third parties), actor (orange oval: people), note (yellow sticky), class (violet UML box), entity (green ER box), state (blue). Use "color" only when colour carries meaning (red for failure, green for success).
- For architecture and system diagrams give nodes an "icon" (server, database, cache, queue, load-balancer, gateway, event-bus, cdn, cloud, client, phone, monitor, user, users, cart, payment, package, chart, auth, api, worker, storage, compute, container, microservice, ai, workflow, search, mail, notification, scheduler ...). An icon turns a node into a card with the icon above its label.
- Lines: solid for the main flow, "dashed" for async, optional, return or dependency links, "dotted" for weak or inferred links. Use "arrowhead": "none" for plain associations; give both ends an arrow ("startArrowhead": "arrow") for two-way traffic.
- Keep it lean and legible: one idea per diagram, 6 to 12 nodes, short labels, about one to one-and-a-half edges per node. Label decision branches ("Yes" / "No") and only label other edges when it adds meaning. Never link every node to a monitoring, logging or auth box: connect the two or three that matter.
- Direction: "down" for hierarchies, decisions, org charts and class diagrams; "right" for pipelines and request flows. Use "frame" to give the diagram a title.

Examples (arguments abbreviated to the essentials):

Flowchart with a decision (create_diagram):
{"frame":"Order approval","direction":"down","nodes":[{"id":"s","label":"Order received","kind":"start"},{"id":"c","label":"In stock?","kind":"decision"},{"id":"p","label":"Pack and ship","kind":"process"},{"id":"b","label":"Backorder","kind":"process","color":"orange"},{"id":"e","label":"Done","kind":"end"}],"edges":[{"from":"s","to":"c"},{"from":"c","to":"p","label":"Yes"},{"from":"c","to":"b","label":"No"},{"from":"p","to":"e"},{"from":"b","to":"e","style":"dashed"}]}

Architecture with icons (create_diagram):
{"frame":"Web platform","direction":"right","nodes":[{"id":"c","label":"Client","kind":"external","icon":"client"},{"id":"lb","label":"Load Balancer","kind":"service","icon":"load-balancer"},{"id":"app","label":"Application Servers","kind":"service","icon":"server"},{"id":"cache","label":"Cache","kind":"data","icon":"cache","color":"green"},{"id":"db","label":"Database","kind":"data","icon":"database","color":"yellow"},{"id":"q","label":"Message Queue","kind":"process","icon":"queue","color":"red"},{"id":"w","label":"Workers","kind":"process","icon":"worker","color":"red"}],"edges":[{"from":"c","to":"lb"},{"from":"lb","to":"app"},{"from":"app","to":"cache","startArrowhead":"arrow"},{"from":"cache","to":"db","startArrowhead":"arrow"},{"from":"app","to":"q"},{"from":"q","to":"w","style":"dashed"}]}

UML class diagram (create_diagram, "down"; members go in the label after "---"):
{"direction":"down","nodes":[{"id":"cu","label":"Customer\\n---\\n+ id: int\\n+ name: string","kind":"class"},{"id":"pr","label":"PremiumCustomer\\n---\\n+ discount(): float","kind":"class"},{"id":"or","label":"Order\\n---\\n+ id: int\\n+ total(): Money","kind":"class"},{"id":"li","label":"OrderLine\\n---\\n+ qty: int","kind":"class"}],"edges":[{"from":"cu","to":"pr","startArrowhead":"triangle_outline","arrowhead":"none"},{"from":"cu","to":"or","label":"places","arrowhead":"arrow"},{"from":"or","to":"li","startArrowhead":"diamond","arrowhead":"none"}]}
(Draw every edge from the upper class to the lower one so parents sit above children: inheritance = "startArrowhead":"triangle_outline" with "arrowhead":"none", the hollow triangle at the parent; composition = "startArrowhead":"diamond" at the owner; dependency = dashed with an open arrow.)

Sequence diagram (create_sequence_diagram, never create_diagram, for anything with time-ordered messages between participants):
{"title":"Login","participants":[{"id":"u","label":"User","kind":"actor"},{"id":"w","label":"Web app"},{"id":"a","label":"Auth API"},{"id":"d","label":"Users DB","kind":"data"}],"messages":[{"from":"u","to":"w","label":"Submit credentials"},{"from":"w","to":"a","label":"POST /login"},{"from":"a","to":"d","label":"Find user"},{"from":"d","to":"a","label":"User row","kind":"reply"},{"from":"a","to":"a","label":"Verify password","kind":"self"},{"from":"a","to":"w","label":"Token","kind":"reply"}]}

State machine (create_diagram): kinds start, state, end; label each edge with the event; dashed for error or timeout transitions.
{"direction":"right","nodes":[{"id":"s","label":"Start","kind":"start"},{"id":"i","label":"Idle","kind":"state"},{"id":"r","label":"Running","kind":"state"},{"id":"f","label":"Failed","kind":"state","color":"red"}],"edges":[{"from":"s","to":"i"},{"from":"i","to":"r","label":"start"},{"from":"r","to":"i","label":"stop"},{"from":"r","to":"f","label":"error","style":"dashed"}]}

ER diagram (create_diagram): kind entity, attributes after "---", edges with "arrowhead":"none" labelled with the cardinality ("1 : N").
Org chart / tree (create_diagram, "down"): colour by level (blue leadership, green managers, gray staff), "arrowhead":"none".`;
