// ============================================================
//  DIGITAL FAMILY TREE CREATOR  -  script.js
//
//  Every person is stored (in localStorage) like this:
//  {
//     id:       "unique id",
//     name:     "Ramesh",
//     age:      72,
//     gender:   "Male" / "Female" / "Other",
//     relation: "Grandfather",
//     spouse:   "id of husband / wife"  (or "")
//     parents:  ["id of parent 1", "id of parent 2"]  (0, 1 or 2 ids)
//  }
//
//  Old versions of this project saved only one "relatedTo" id.
//  That old data is converted automatically (see upgradeOldData).
// ============================================================

const STORAGE_KEY = "familyMembers";
const VIEW_KEY = "familyTreeView";


// ------------------------------------------------------------
//  STORAGE
// ------------------------------------------------------------

function readStorage() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return Array.isArray(data) ? data : [];
    } catch (error) {
        return [];
    }
}

// Get family members from local storage (old data is upgraded first)
function getMembers() {
    const members = readStorage();

    if (upgradeOldData(members)) {
        saveMembers(members);
    }

    return members;
}

// Save family members
function saveMembers(members) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(members));
}


// ------------------------------------------------------------
//  OLD DATA -> NEW DATA
// ------------------------------------------------------------

function guessGender(relation) {
    const male = ["Father", "Brother", "Grandfather", "Uncle", "Son",
                  "Husband", "Grandson", "Son in Law"];
    const female = ["Mother", "Sister", "Grandmother", "Aunt", "Daughter",
                    "Wife", "Granddaughter", "Daughter in Law"];

    if (male.includes(relation)) return "Male";
    if (female.includes(relation)) return "Female";
    return "";
}

function addParent(child, parentId) {
    if (child.id !== parentId &&
        child.parents.length < 2 &&
        !child.parents.includes(parentId)) {
        child.parents.push(parentId);
    }
}

// Returns true if anything was changed
function upgradeOldData(members) {

    let changed = false;
    let hadOldLinks = false;
    const lookup = makeLookup(members);

    // 1. Make sure every person has the new fields
    members.forEach(function(member) {
        if (!Array.isArray(member.parents)) {
            member.parents = [];
            changed = true;
        }
        if (typeof member.spouse !== "string") {
            member.spouse = "";
            changed = true;
        }
        if (typeof member.gender !== "string") {
            member.gender = guessGender(member.relation);
            changed = true;
        }
        if ("relatedTo" in member) {
            hadOldLinks = true;
        }
    });

    // 2. Son / Daughter -> the connected person is the parent
    //    Father / Mother -> this person is the parent of the connected one
    members.forEach(function(member) {
        const other = lookup[member.relatedTo];
        if (!other) return;

        if (member.relation === "Son" || member.relation === "Daughter") {
            addParent(member, other.id);
        }
        if (member.relation === "Father" || member.relation === "Mother") {
            addParent(other, member.id);
        }
    });

    // 3. Brother / Sister -> same parents as the connected person
    members.forEach(function(member) {
        const other = lookup[member.relatedTo];
        if (!other) return;

        if (member.relation === "Brother" || member.relation === "Sister") {
            other.parents.forEach(function(parentId) {
                addParent(member, parentId);
            });
        }
    });

    // 4. The old single link is no longer needed
    members.forEach(function(member) {
        if ("relatedTo" in member) {
            delete member.relatedTo;
            changed = true;
        }
    });

    // 5. Two parents of the same child are a couple
    if (hadOldLinks) {
        members.forEach(function(member) {
            if (member.parents.length === 2) {
                const a = lookup[member.parents[0]];
                const b = lookup[member.parents[1]];

                if (a && b && !a.spouse && !b.spouse) {
                    a.spouse = b.id;
                    b.spouse = a.id;
                    changed = true;
                }
            }
        });
    }

    return changed;
}


// ------------------------------------------------------------
//  SMALL HELPERS
// ------------------------------------------------------------

// Quick way to create an element
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

// { id: member } so a person can be found quickly
function makeLookup(members) {
    const lookup = {};
    members.forEach(function(member) {
        lookup[member.id] = member;
    });
    return lookup;
}

function getChildren(members, id) {
    return members.filter(function(member) {
        return member.parents.includes(id);
    });
}

// Children, grandchildren, great grandchildren ...
function getDescendantIds(members, id) {
    const found = [];
    const waiting = [id];

    while (waiting.length > 0) {
        const current = waiting.shift();

        getChildren(members, current).forEach(function(child) {
            if (!found.includes(child.id)) {
                found.push(child.id);
                waiting.push(child.id);
            }
        });
    }

    return found;
}

function memberLabel(member) {
    return member.name + " (" + member.relation + ", " + member.age + ")";
}

function spouseLabel(spouse) {
    if (spouse.gender === "Male") return "Husband";
    if (spouse.gender === "Female") return "Wife";
    return "Spouse";
}

function addInfo(card, label, value) {
    const line = el("p");
    line.appendChild(el("strong", "", label + ": "));
    line.appendChild(document.createTextNode(String(value)));
    card.appendChild(line);
}

// Delete a person and remove every link that points to them
function deleteMember(id) {
    const members = getMembers().filter(function(person) {
        return person.id !== id;
    });

    members.forEach(function(person) {
        if (person.spouse === id) {
            person.spouse = "";
        }
        person.parents = person.parents.filter(function(parentId) {
            return parentId !== id;
        });
    });

    saveMembers(members);
}

// Member card used on the Members page and in the "Member Cards" view.
// If onDelete is given, Edit and Delete buttons are shown.
function buildMemberCard(member, members, onDelete) {

    const lookup = makeLookup(members);
    const card = el("div", "member-card");

    card.appendChild(el("div", "card-icon", "👤"));
    card.appendChild(el("h3", "", member.name));

    addInfo(card, "Age", member.age);
    addInfo(card, "Relationship", member.relation);

    const spouse = lookup[member.spouse];
    addInfo(card,
            spouse ? spouseLabel(spouse) : "Spouse",
            spouse ? spouse.name : "None");

    const parentNames = member.parents
        .filter(function(parentId) { return lookup[parentId]; })
        .map(function(parentId) { return lookup[parentId].name; });

    addInfo(card,
            parentNames.length === 1 ? "Parent" : "Parents",
            parentNames.length > 0 ? parentNames.join(" & ") : "Not added");

    const childNames = getChildren(members, member.id).map(function(child) {
        return child.name;
    });

    addInfo(card, "Children",
            childNames.length > 0 ? childNames.join(", ") : "None");

    if (onDelete) {
        const actions = el("div", "card-actions");

        const editLink = el("a", "button edit-btn", "Edit");
        editLink.href = "add-member.html?edit=" + encodeURIComponent(member.id);

        const deleteButton = el("button", "delete-btn", "Delete");
        deleteButton.type = "button";

        deleteButton.addEventListener("click", function() {
            if (confirm("Do you want to delete " + member.name + "?\n" +
                        "Their family links will be removed.")) {
                deleteMember(member.id);
                onDelete();
            }
        });

        actions.appendChild(editLink);
        actions.appendChild(deleteButton);
        card.appendChild(actions);
    }

    return card;
}


// ------------------------------------------------------------
//  HOME PAGE: Show total members
// ------------------------------------------------------------
const total = document.getElementById("totalMembers");

if (total) {
    total.textContent = getMembers().length;
}


// ------------------------------------------------------------
//  ADD MEMBER PAGE  (also used for editing: add-member.html?edit=ID)
// ------------------------------------------------------------
const form = document.getElementById("memberForm");

if (form) {

    const spouseSelect = document.getElementById("spouse");
    const parent1Select = document.getElementById("parent1");
    const parent2Select = document.getElementById("parent2");
    const message = document.getElementById("message");

    // Are we editing someone who already exists?
    const editId = new URLSearchParams(window.location.search).get("edit");
    let editingMember = null;

    if (editId) {
        editingMember = getMembers().find(function(person) {
            return person.id === editId;
        }) || null;
    }

    // Fill one dropdown with a list of people
    function fillDropdown(select, emptyText, people, selectedId) {
        select.innerHTML = "";

        const none = document.createElement("option");
        none.value = "";
        none.textContent = emptyText;
        select.appendChild(none);

        people.forEach(function(person) {
            const option = document.createElement("option");
            option.value = person.id;
            option.textContent = memberLabel(person);
            select.appendChild(option);
        });

        select.value = selectedId || "";
    }

    // Spouse: only people who are not married yet.
    // Parents: everybody except the person himself and his descendants.
    function fillAllDropdowns() {

        const members = getMembers();
        const hidden = [];

        if (editingMember) {
            hidden.push(editingMember.id);
            getDescendantIds(members, editingMember.id).forEach(function(id) {
                hidden.push(id);
            });
        }

        const spouseChoices = members.filter(function(person) {
            if (editingMember &&
                (hidden.includes(person.id) ||
                 editingMember.parents.includes(person.id))) {
                return false;
            }
            return !person.spouse ||
                   (editingMember && person.spouse === editingMember.id);
        });

        const parentChoices = members.filter(function(person) {
            return !hidden.includes(person.id);
        });

        fillDropdown(spouseSelect, "None",
                     spouseChoices,
                     editingMember ? editingMember.spouse : "");

        fillDropdown(parent1Select, "None",
                     parentChoices,
                     editingMember ? editingMember.parents[0] : "");

        fillDropdown(parent2Select, "None",
                     parentChoices,
                     editingMember ? editingMember.parents[1] : "");
    }

    // If Parent 1 is married, Parent 2 is filled with the husband / wife
    function suggestPartner(changedSelect, otherSelect) {
        const chosen = getMembers().find(function(person) {
            return person.id === changedSelect.value;
        });

        if (chosen && chosen.spouse && !otherSelect.value) {
            const exists = Array.from(otherSelect.options).some(function(o) {
                return o.value === chosen.spouse;
            });

            if (exists) {
                otherSelect.value = chosen.spouse;
            }
        }
    }

    parent1Select.addEventListener("change", function() {
        suggestPartner(parent1Select, parent2Select);
    });

    parent2Select.addEventListener("change", function() {
        suggestPartner(parent2Select, parent1Select);
    });

    function showMessage(text, isError) {
        message.textContent = text;
        message.style.color = isError ? "red" : "green";
    }

    fillAllDropdowns();

    // Edit mode: show the old details in the form
    if (editId && !editingMember) {
        showMessage("That member was not found.", true);
    }

    if (editingMember) {
        document.getElementById("formTitle").textContent =
            "Edit " + editingMember.name;
        document.getElementById("saveBtn").textContent = "Update Member";
        document.getElementById("cancelEdit").hidden = false;

        document.getElementById("name").value = editingMember.name;
        document.getElementById("age").value = editingMember.age;
        document.getElementById("gender").value = editingMember.gender;
        document.getElementById("relation").value = editingMember.relation;
    }

    form.addEventListener("submit", function(event) {

        event.preventDefault();

        const name = document.getElementById("name").value.trim();
        const age = Number(document.getElementById("age").value);
        const gender = document.getElementById("gender").value;
        const relation = document.getElementById("relation").value;
        const spouseId = spouseSelect.value;

        // Parent 1 and Parent 2 (ignore empty ones)
        const parentIds = [parent1Select.value, parent2Select.value]
            .filter(function(id) { return id !== ""; });

        // Form validation
        if (name === "" || !gender || !relation ||
            !Number.isInteger(age) || age < 0 || age > 120) {

            showMessage("Please enter valid details.", true);
            return;
        }

        if (parentIds.length === 2 && parentIds[0] === parentIds[1]) {
            showMessage("Parent 1 and Parent 2 must be two different people.", true);
            return;
        }

        if (spouseId && parentIds.includes(spouseId)) {
            showMessage("A person cannot be both a spouse and a parent.", true);
            return;
        }

        const members = getMembers();
        const lookup = makeLookup(members);
        const id = editingMember ? editingMember.id : Date.now().toString();

        // A parent must be older than the child
        for (let i = 0; i < parentIds.length; i++) {
            const parent = lookup[parentIds[i]];

            if (parent.age <= age) {
                showMessage(parent.name + " must be older than " + name +
                            " to be a parent.", true);
                return;
            }
        }

        // When editing: this person must also stay older than own children
        if (editingMember) {
            const kids = getChildren(members, id);

            for (let i = 0; i < kids.length; i++) {
                if (kids[i].age >= age) {
                    showMessage(name + " must be older than their child " +
                                kids[i].name + ".", true);
                    return;
                }
            }
        }

        // Two parents of one child must be a couple
        let notice = "";

        if (parentIds.length === 2) {
            const a = lookup[parentIds[0]];
            const b = lookup[parentIds[1]];

            if (a.spouse !== b.id) {
                if (!a.spouse && !b.spouse) {
                    a.spouse = b.id;
                    b.spouse = a.id;
                    notice = " " + a.name + " and " + b.name +
                             " were also linked as a couple.";
                } else {
                    showMessage("Parent 1 and Parent 2 must be a married couple. " +
                                "One of them is married to someone else.", true);
                    return;
                }
            }
        }

        // Create or update the person
        let member;

        if (editingMember) {
            member = lookup[id];
        } else {
            member = { id: id, spouse: "", parents: [] };
            members.push(member);
            lookup[id] = member;
        }

        member.name = name;
        member.age = age;
        member.gender = gender;
        member.relation = relation;
        member.parents = parentIds;

        // Spouse link works both ways (husband <-> wife)
        if (member.spouse && member.spouse !== spouseId && lookup[member.spouse]) {
            lookup[member.spouse].spouse = "";
        }

        if (spouseId && lookup[spouseId]) {
            const partner = lookup[spouseId];

            if (partner.spouse && partner.spouse !== id && lookup[partner.spouse]) {
                lookup[partner.spouse].spouse = "";
            }
            partner.spouse = id;
        }

        member.spouse = lookup[spouseId] ? spouseId : "";

        saveMembers(members);

        if (editingMember) {
            showMessage("Member updated successfully!" + notice, false);
            setTimeout(function() {
                window.location.href = "members.html";
            }, 1200);
        } else {
            showMessage("Member added successfully!" + notice, false);
            form.reset();
            fillAllDropdowns();
            document.getElementById("name").focus();
        }
    });
}


// ------------------------------------------------------------
//  MEMBERS PAGE
// ------------------------------------------------------------
const memberList = document.getElementById("memberList");

if (memberList) {

    const search = document.getElementById("search");

    function displayMembers(searchText = "") {

        const members = getMembers();

        memberList.innerHTML = "";

        const filtered = members.filter(function(member) {
            return member.name.toLowerCase().includes(
                searchText.toLowerCase()
            );
        });

        if (filtered.length === 0) {
            memberList.textContent = members.length === 0
                ? "No family members added yet."
                : "No matching members found.";
            return;
        }

        filtered.forEach(function(member) {
            memberList.appendChild(
                buildMemberCard(member, members, function() {
                    displayMembers(search.value);
                })
            );
        });
    }

    // Search members
    search.addEventListener("input", function() {
        displayMembers(search.value);
    });

    displayMembers();
}


// ------------------------------------------------------------
//  FAMILY TREE PAGE
//  Two views:  "tree"  = Classic Tree (connected branches)
//              "cards" = Member Cards
// ------------------------------------------------------------

// A sample family (same people as family.xml)
const SAMPLE_FAMILY = [
    { id: "p1",  name: "Ramesh", age: 72, gender: "Male",   relation: "Grandfather",    spouse: "p2",  parents: [] },
    { id: "p2",  name: "Kamla",  age: 68, gender: "Female", relation: "Grandmother",    spouse: "p1",  parents: [] },
    { id: "p3",  name: "Sunita", age: 46, gender: "Female", relation: "Daughter",       spouse: "p5",  parents: ["p1", "p2"] },
    { id: "p4",  name: "Meena",  age: 44, gender: "Female", relation: "Daughter",       spouse: "p6",  parents: ["p1", "p2"] },
    { id: "p5",  name: "Suresh", age: 48, gender: "Male",   relation: "Son in Law",     spouse: "p3",  parents: [] },
    { id: "p6",  name: "Rajesh", age: 46, gender: "Male",   relation: "Son in Law",     spouse: "p4",  parents: [] },
    { id: "p7",  name: "Aarav",  age: 22, gender: "Male",   relation: "Grandson",       spouse: "",    parents: ["p3", "p5"] },
    { id: "p8",  name: "Anaya",  age: 19, gender: "Female", relation: "Granddaughter",  spouse: "",    parents: ["p3", "p5"] },
    { id: "p9",  name: "Rohan",  age: 26, gender: "Male",   relation: "Grandson",       spouse: "p11", parents: ["p4", "p6"] },
    { id: "p10", name: "Diya",   age: 24, gender: "Female", relation: "Granddaughter",  spouse: "",    parents: ["p4", "p6"] },
    { id: "p11", name: "Priya",  age: 25, gender: "Female", relation: "Wife",           spouse: "p9",  parents: [] },
    { id: "p12", name: "Kabir",  age: 2,  gender: "Male",   relation: "Great Grandchild", spouse: "",  parents: ["p9", "p11"] }
];

// Simple person picture (head + shoulders)
const AVATAR_SVG =
    '<svg viewBox="0 0 64 64" aria-hidden="true">' +
    '<circle cx="32" cy="24" r="9" fill="#fff" stroke="#1c1b4b" stroke-width="2.5"/>' +
    '<path d="M14 58c0-12 8-17 18-17s18 5 18 17z" fill="#fff" ' +
    'stroke="#1c1b4b" stroke-width="2.5" stroke-linejoin="round"/>' +
    '</svg>';

const treeCanvas = document.getElementById("treeCanvas");

if (treeCanvas) {

    const treeWrap = document.getElementById("treeWrap");
    const cardView = document.getElementById("cardView");
    const emptyBox = document.getElementById("emptyBox");
    const viewToggle = document.getElementById("viewToggle");
    const treeHelp = document.getElementById("treeHelp");
    const showTreeBtn = document.getElementById("showTree");
    const showCardsBtn = document.getElementById("showCards");

    let currentView = "tree";

    try {
        if (localStorage.getItem(VIEW_KEY) === "cards") {
            currentView = "cards";
        }
    } catch (error) {
        currentView = "tree";
    }

    // One person in the tree: picture + name + relationship
    function buildPerson(member) {
        const box = el("div", "person");
        box.dataset.id = member.id;
        box.tabIndex = 0;
        box.title = member.name + " - " + member.relation +
                    ", age " + member.age;

        const avatar = el("div", "avatar");
        avatar.innerHTML = AVATAR_SVG;

        box.appendChild(avatar);
        box.appendChild(el("div", "person-name", member.name));
        box.appendChild(el("div", "person-role", member.relation));

        return box;
    }

    // Build the classic tree: couples side by side, children below
    function buildClassicTree(members) {

        const lookup = makeLookup(members);
        const drawn = [];
        const roots = el("div", "roots");

        function hasParentsInTree(member) {
            return member.parents.some(function(parentId) {
                return lookup[parentId];
            });
        }

        // One "branch" = a person (and husband / wife) + all their children
        function buildBranch(person) {

            const branch = el("div", "branch");
            const couple = el("div", "couple");

            drawn.push(person.id);
            couple.appendChild(buildPerson(person));

            let partner = lookup[person.spouse];

            if (partner && !drawn.includes(partner.id)) {
                drawn.push(partner.id);
                couple.appendChild(buildPerson(partner));
            } else {
                partner = null;
            }

            branch.appendChild(couple);

            // Children of this couple, oldest first
            const kids = members.filter(function(child) {
                return !drawn.includes(child.id) &&
                       (child.parents.includes(person.id) ||
                        (partner && child.parents.includes(partner.id)));
            });

            kids.sort(function(a, b) {
                return b.age - a.age;
            });

            if (kids.length > 0) {
                const row = el("div", "children");

                kids.forEach(function(kid) {
                    if (!drawn.includes(kid.id)) {
                        row.appendChild(buildBranch(kid));
                    }
                });

                branch.appendChild(row);
            }

            return branch;
        }

        // Start with people who have no parents in the tree.
        // A husband / wife who married into the family is drawn
        // next to their partner, so they do not start a new branch.
        members.forEach(function(member) {

            if (drawn.includes(member.id)) return;
            if (hasParentsInTree(member)) return;

            const partner = lookup[member.spouse];
            if (partner && hasParentsInTree(partner)) return;

            roots.appendChild(buildBranch(member));
        });

        // Safety: anybody still missing is shown as a separate branch
        members.forEach(function(member) {
            if (!drawn.includes(member.id)) {
                roots.appendChild(buildBranch(member));
            }
        });

        treeCanvas.appendChild(roots);
    }

    // Draw the connecting lines with SVG
    //   - line between husband and wife
    //   - line down from the couple (or single parent) to a bar,
    //     and from the bar down to every child
    function drawLines() {

        const old = treeCanvas.querySelector("svg.lines");
        if (old) old.remove();

        if (treeWrap.hidden) return;

        const NS = "http://www.w3.org/2000/svg";
        const base = treeCanvas.getBoundingClientRect();
        const svg = document.createElementNS(NS, "svg");

        svg.setAttribute("class", "lines");
        svg.setAttribute("width", treeCanvas.offsetWidth);
        svg.setAttribute("height", treeCanvas.offsetHeight);

        function position(node) {
            const r = node.getBoundingClientRect();
            return {
                left: r.left - base.left,
                right: r.right - base.left,
                top: r.top - base.top,
                bottom: r.bottom - base.top,
                centerX: (r.left + r.right) / 2 - base.left,
                centerY: (r.top + r.bottom) / 2 - base.top
            };
        }

        function line(x1, y1, x2, y2) {
            const l = document.createElementNS(NS, "line");
            l.setAttribute("x1", x1);
            l.setAttribute("y1", y1);
            l.setAttribute("x2", x2);
            l.setAttribute("y2", y2);
            svg.appendChild(l);
        }

        treeCanvas.querySelectorAll(".branch").forEach(function(branch) {

            const people = branch.querySelectorAll(":scope > .couple > .person");
            const row = branch.querySelector(":scope > .children");

            let startX, startY;

            if (people.length === 2) {
                // husband - wife line
                const a = position(people[0].querySelector(".avatar"));
                const b = position(people[1].querySelector(".avatar"));

                line(a.right, a.centerY, b.left, b.centerY);

                // children hang from the middle of that line
                startX = (a.right + b.left) / 2;
                startY = a.centerY;
            } else {
                const p = position(people[0]);
                startX = p.centerX;
                startY = p.bottom;
            }

            if (!row) return;

            // lowest point of the parents, highest point of the children
            let parentsBottom = 0;
            people.forEach(function(person) {
                parentsBottom = Math.max(parentsBottom, position(person).bottom);
            });

            const childAvatars = Array.from(row.children).map(function(childBranch) {
                return position(childBranch.querySelector(
                    ":scope > .couple > .person > .avatar"));
            });

            let childrenTop = Infinity;
            childAvatars.forEach(function(c) {
                childrenTop = Math.min(childrenTop, c.top);
            });

            const barY = Math.round((parentsBottom + childrenTop) / 2);

            // A child almost exactly below the parents gets a perfectly
            // straight line (avoids a 1px bend caused by rounding)
            const childXs = childAvatars.map(function(c) {
                return Math.abs(c.centerX - startX) < 2 ? startX : c.centerX;
            });

            const xs = childXs.concat([startX]);

            line(startX, startY, startX, barY);
            line(Math.min.apply(null, xs), barY, Math.max.apply(null, xs), barY);

            childAvatars.forEach(function(c, i) {
                line(childXs[i], barY, childXs[i], c.top);
            });
        });

        treeCanvas.insertBefore(svg, treeCanvas.firstChild);
    }

    // Show the selected view
    function showView(view) {

        currentView = view;

        try {
            localStorage.setItem(VIEW_KEY, view);
        } catch (error) {
            // view is simply not remembered
        }

        const hasMembers = emptyBox.hidden;

        treeWrap.hidden = !hasMembers || view !== "tree";
        cardView.hidden = !hasMembers || view !== "cards";
        treeHelp.hidden = treeWrap.hidden;

        showTreeBtn.classList.toggle("active", view === "tree");
        showCardsBtn.classList.toggle("active", view === "cards");
        showTreeBtn.setAttribute("aria-pressed", view === "tree");
        showCardsBtn.setAttribute("aria-pressed", view === "cards");

        drawLines();
    }

    function renderFamily() {

        const members = getMembers();

        treeCanvas.innerHTML = "";
        cardView.innerHTML = "";

        emptyBox.hidden = members.length > 0;
        viewToggle.hidden = members.length === 0;

        if (members.length > 0) {
            buildClassicTree(members);

            members.forEach(function(member) {
                cardView.appendChild(buildMemberCard(member, members));
            });
        }

        showView(currentView);
    }

    showTreeBtn.addEventListener("click", function() {
        showView("tree");
    });

    showCardsBtn.addEventListener("click", function() {
        showView("cards");
    });

    document.getElementById("sampleBtn").addEventListener("click", function() {
        saveMembers(JSON.parse(JSON.stringify(SAMPLE_FAMILY)));
        renderFamily();
    });

    window.addEventListener("resize", drawLines);

    renderFamily();

    // fonts can change the size of the names, so draw once more
    if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(drawLines);
    }
}


// ------------------------------------------------------------
//  ABOUT PAGE: LOAD XML FILE
// ------------------------------------------------------------
const xmlButton = document.getElementById("loadXML");

if (xmlButton) {

    xmlButton.addEventListener("click", function() {

        fetch("family.xml")
            .then(function(response) {
                if (!response.ok) {
                    throw new Error("XML file not found.");
                }
                return response.text();
            })
            .then(function(data) {

                const parser = new DOMParser();

                const xml = parser.parseFromString(
                    data, "text/xml"
                );

                if (xml.querySelector("parsererror")) {
                    throw new Error("Invalid XML file.");
                }

                const people = xml.getElementsByTagName("person");
                const output = document.getElementById("xmlData");

                output.innerHTML = "";
                output.className = "member-list";

                // id -> name, so "ref" links can be shown as names
                const names = {};

                for (let i = 0; i < people.length; i++) {
                    names[people[i].getAttribute("id")] = people[i]
                        .getElementsByTagName("name")[0].textContent;
                }

                function text(person, tag) {
                    const found = person.getElementsByTagName(tag)[0];
                    return found ? found.textContent : "";
                }

                for (let i = 0; i < people.length; i++) {

                    const person = people[i];
                    const card = el("div", "member-card");

                    card.appendChild(el("h3", "", text(person, "name")));
                    addInfo(card, "Relationship", text(person, "relationship"));
                    addInfo(card, "Age", text(person, "age"));

                    const spouse = person.getElementsByTagName("spouse")[0];
                    addInfo(card, "Spouse",
                            spouse ? names[spouse.getAttribute("ref")] : "None");

                    const parents = person.getElementsByTagName("parent");
                    const parentNames = [];

                    for (let j = 0; j < parents.length; j++) {
                        parentNames.push(names[parents[j].getAttribute("ref")]);
                    }

                    addInfo(card, "Parents",
                            parentNames.length > 0 ? parentNames.join(" & ") : "None");

                    output.appendChild(card);
                }
            })
            .catch(function(error) {
                document.getElementById("xmlData").textContent =
                    error.message + " Run using Live Server.";
            });
    });
}
