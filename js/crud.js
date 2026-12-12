/**
 * Module 2: Institutional Data Management (Departments, Faculty, Subjects, Batches, Rooms & Labs)
 */
const CrudModule = (() => {
  const CONFIG = {
    departments: {
      title: 'Departments',
      idField: 'id',
      columns: ['ID', 'Name', 'Code'],
      rowCells: d => [d.id, d.name, `<span class="badge badge-primary">${UI.escapeHtml(d.code)}</span>`],
      filterField: null,
      fields: [
        { name: 'id', label: 'Department ID', required: true, placeholder: 'DEPT-CS' },
        { name: 'name', label: 'Department Name', required: true, placeholder: 'Computer Science & Engineering' },
        { name: 'code', label: 'Department Code', required: true, placeholder: 'CSE' }
      ]
    },
    faculty: {
      title: 'Faculty',
      idField: 'id',
      columns: ['ID', 'Name', 'Department', 'Email', 'Available Days'],
      rowCells: f => [
        f.id,
        UI.escapeHtml(f.name),
        `<span class="badge badge-primary">${UI.escapeHtml(f.department)}</span>`,
        UI.escapeHtml(f.email),
        (f.availableDays || []).map(d => d.slice(0, 3)).join(', ')
      ],
      filterField: 'department',
      fields: [
        { name: 'id', label: 'Faculty ID', required: true, placeholder: 'FAC-106' },
        { name: 'name', label: 'Full Name', required: true, placeholder: 'Dr. Meera Krishnan' },
        { name: 'department', label: 'Department Code', required: true, type: 'deptSelect' },
        { name: 'email', label: 'Email', required: true, type: 'email', placeholder: 'meera@nexus.edu' },
        { name: 'availableDays', label: 'Available Days', type: 'daysCheck' },
        { name: 'availableSlots', label: 'Available Time Slots', type: 'slotsCheck' }
      ]
    },
    subjects: {
      title: 'Subjects',
      idField: 'code',
      columns: ['Code', 'Name', 'Department', 'Sem', 'Faculty', 'Hrs/Wk', 'Type'],
      rowCells: s => {
        const fac = Store.getAll('faculty').find(f => f.id === s.facultyId);
        return [
          `<strong>${UI.escapeHtml(s.code)}</strong>`,
          UI.escapeHtml(s.name),
          `<span class="badge badge-primary">${UI.escapeHtml(s.department)}</span>`,
          s.semester,
          fac ? UI.escapeHtml(fac.name) : UI.escapeHtml(s.facultyId),
          s.weeklyHours,
          `<span class="badge ${s.type === 'Lab' ? 'badge-info' : 'badge-success'}">${UI.escapeHtml(s.type)}</span>`
        ];
      },
      filterField: 'department',
      fields: [
        { name: 'code', label: 'Subject Code', required: true, placeholder: 'CS305' },
        { name: 'name', label: 'Subject Name', required: true, placeholder: 'Computer Networks' },
        { name: 'department', label: 'Department Code', required: true, type: 'deptSelect' },
        { name: 'semester', label: 'Semester', required: true, type: 'number', placeholder: '3' },
        { name: 'facultyId', label: 'Assigned Faculty', required: true, type: 'facultySelect' },
        { name: 'weeklyHours', label: 'Weekly Lecture Hours', required: true, type: 'number', placeholder: '3' },
        { name: 'type', label: 'Type', required: true, type: 'select', options: ['Theory', 'Lab'] }
      ]
    },
    batches: {
      title: 'Student Batches',
      idField: 'id',
      columns: ['Batch ID', 'Department', 'Semester', 'Section', 'Student Count'],
      rowCells: b => [
        b.id,
        `<span class="badge badge-primary">${UI.escapeHtml(b.department)}</span>`,
        b.semester,
        b.section,
        b.studentCount
      ],
      filterField: 'department',
      fields: [
        { name: 'id', label: 'Batch ID', required: true, placeholder: 'BAT-CSE3C' },
        { name: 'department', label: 'Department Code', required: true, type: 'deptSelect' },
        { name: 'semester', label: 'Semester', required: true, type: 'number', placeholder: '3' },
        { name: 'section', label: 'Section', required: true, placeholder: 'A' },
        { name: 'studentCount', label: 'Student Count', required: true, type: 'number', placeholder: '55' }
      ]
    },
    rooms: {
      title: 'Classrooms & Laboratories',
      idField: 'id',
      columns: ['Room ID', 'Name', 'Type', 'Capacity', 'Available Days'],
      rowCells: r => [
        r.id,
        UI.escapeHtml(r.name),
        `<span class="badge ${r.type === 'Lab' ? 'badge-info' : 'badge-success'}">${UI.escapeHtml(r.type)}</span>`,
        r.capacity,
        (r.availableDays || []).map(d => d.slice(0, 3)).join(', ')
      ],
      filterField: 'type',
      fields: [
        { name: 'id', label: 'Room ID', required: true, placeholder: 'RM-104' },
        { name: 'name', label: 'Room Name', required: true, placeholder: 'Lecture Hall 104' },
        { name: 'type', label: 'Type', required: true, type: 'select', options: ['Classroom', 'Lab'] },
        { name: 'capacity', label: 'Capacity', required: true, type: 'number', placeholder: '60' },
        { name: 'availableDays', label: 'Available Days', type: 'daysCheck' },
        { name: 'availableSlots', label: 'Available Time Slots', type: 'slotsCheck' }
      ]
    }
  };

  let state = { search: '', filter: '' };

  function render(container, entity) {
    const cfg = CONFIG[entity];
    const items = Store.getAll(entity);
    const depts = Store.getAll('departments');

    let filterOptions = [];
    if (cfg.filterField === 'department') filterOptions = depts.map(d => d.code);
    if (cfg.filterField === 'type') filterOptions = ['Classroom', 'Lab'];

    const filtered = items.filter(item => {
      const matchSearch = !state.search || JSON.stringify(item).toLowerCase().includes(state.search.toLowerCase());
      const matchFilter = !state.filter || item[cfg.filterField] === state.filter;
      return matchSearch && matchFilter;
    });

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">${cfg.title} (${filtered.length})</div>
          <button class="btn btn-primary btn-sm" id="addEntityBtn">+ Add ${cfg.title.slice(0, -1)}</button>
        </div>
        <div class="card-body">
          <div class="toolbar">
            <div class="toolbar-left">
              <input type="text" class="form-control" id="crudSearch" placeholder="Search ${cfg.title.toLowerCase()}..." value="${UI.escapeHtml(state.search)}" style="min-width:220px;" />
              ${cfg.filterField ? `
                <select class="form-control" id="crudFilter">
                  <option value="">All ${cfg.filterField}</option>
                  ${filterOptions.map(o => `<option value="${UI.escapeHtml(o)}" ${state.filter === o ? 'selected' : ''}>${UI.escapeHtml(o)}</option>`).join('')}
                </select>
              ` : ''}
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  ${cfg.columns.map(c => `<th>${c}</th>`).join('')}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.length ? filtered.map(item => `
                  <tr>
                    ${cfg.rowCells(item).map(cell => `<td>${cell}</td>`).join('')}
                    <td class="actions-cell">
                      <button class="btn btn-outline btn-xs" data-view="${UI.escapeHtml(item[cfg.idField])}">View</button>
                      <button class="btn btn-outline btn-xs" data-edit="${UI.escapeHtml(item[cfg.idField])}">Edit</button>
                      <button class="btn btn-danger btn-xs" data-del="${UI.escapeHtml(item[cfg.idField])}">Delete</button>
                    </td>
                  </tr>
                `).join('') : `<tr><td colspan="${cfg.columns.length + 1}"><div class="empty-state">No records found.</div></td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    document.getElementById('crudSearch').oninput = e => {
      state.search = e.target.value;
      render(container, entity);
    };
    const filterEl = document.getElementById('crudFilter');
    if (filterEl) {
      filterEl.onchange = e => {
        state.filter = e.target.value;
        render(container, entity);
      };
    }

    document.getElementById('addEntityBtn').onclick = () => openFormModal(container, entity, null);

    container.querySelectorAll('[data-view]').forEach(btn => {
      btn.onclick = () => {
        const item = items.find(i => i[cfg.idField] === btn.dataset.view);
        if (item) openViewModal(cfg.title, item);
      };
    });

    container.querySelectorAll('[data-edit]').forEach(btn => {
      btn.onclick = () => {
        const item = items.find(i => i[cfg.idField] === btn.dataset.edit);
        if (item) openFormModal(container, entity, item);
      };
    });

    container.querySelectorAll('[data-del]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.del;
        UI.confirmDialog('Confirm Deletion', `Are you sure you want to delete ${id}?`, () => {
          const updated = Store.getAll(entity).filter(i => i[cfg.idField] !== id);
          Store.saveAll(entity, updated);
          Store.logActivity(`Deleted ${entity}`, `Removed record ${id}`);
          UI.toast(`${id} deleted`, 'success');
          render(container, entity);
        });
      };
    });
  }

  function openViewModal(title, item) {
    const rows = Object.entries(item).map(([k, v]) => `
      <tr>
        <th style="width:35%;">${UI.escapeHtml(k)}</th>
        <td>${Array.isArray(v) ? UI.escapeHtml(v.join(', ')) : UI.escapeHtml(v)}</td>
      </tr>
    `).join('');
    UI.openModal(`${title} Details`, `<table>${rows}</table>`, `<button class="btn btn-primary" onclick="UI.closeModal()">Close</button>`);
  }

  function openFormModal(container, entity, existing) {
    const cfg = CONFIG[entity];
    const depts = Store.getAll('departments');
    const faculty = Store.getAll('faculty');
    const isEdit = Boolean(existing);

    const formHtml = cfg.fields.map(f => {
      const val = existing ? existing[f.name] : '';
      const disabled = isEdit && f.name === cfg.idField ? 'readonly' : '';

      if (f.type === 'deptSelect') {
        return `<div class="form-group">
          <label class="form-label">${f.label}</label>
          <select class="form-control" name="${f.name}" required>
            ${depts.map(d => `<option value="${UI.escapeHtml(d.code)}" ${val === d.code ? 'selected' : ''}>${UI.escapeHtml(d.code)} — ${UI.escapeHtml(d.name)}</option>`).join('')}
          </select>
        </div>`;
      }
      if (f.type === 'facultySelect') {
        return `<div class="form-group">
          <label class="form-label">${f.label}</label>
          <select class="form-control" name="${f.name}" required>
            ${faculty.map(fac => `<option value="${UI.escapeHtml(fac.id)}" ${val === fac.id ? 'selected' : ''}>${UI.escapeHtml(fac.name)} (${UI.escapeHtml(fac.department)})</option>`).join('')}
          </select>
        </div>`;
      }
      if (f.type === 'select') {
        return `<div class="form-group">
          <label class="form-label">${f.label}</label>
          <select class="form-control" name="${f.name}" required>
            ${f.options.map(o => `<option value="${o}" ${val === o ? 'selected' : ''}>${o}</option>`).join('')}
          </select>
        </div>`;
      }
      if (f.type === 'daysCheck') {
        const selected = Array.isArray(val) ? val : Store.DAYS;
        return `<div class="form-group">
          <label class="form-label">${f.label}</label>
          <div class="checkbox-group">
            ${Store.DAYS.map(d => `<label class="checkbox-pill"><input type="checkbox" name="${f.name}" value="${d}" ${selected.includes(d) ? 'checked' : ''} /> ${d.slice(0, 3)}</label>`).join('')}
          </div>
        </div>`;
      }
      if (f.type === 'slotsCheck') {
        const selected = Array.isArray(val) ? val : Store.DEFAULT_SLOTS;
        return `<div class="form-group">
          <label class="form-label">${f.label}</label>
          <div class="checkbox-group">
            ${Store.DEFAULT_SLOTS.map(s => `<label class="checkbox-pill"><input type="checkbox" name="${f.name}" value="${s}" ${selected.includes(s) ? 'checked' : ''} /> ${s}</label>`).join('')}
          </div>
        </div>`;
      }

      return `<div class="form-group">
        <label class="form-label">${f.label}</label>
        <input class="form-control" type="${f.type || 'text'}" name="${f.name}" value="${UI.escapeHtml(val)}" placeholder="${f.placeholder || ''}" ${f.required ? 'required' : ''} ${disabled} />
      </div>`;
    }).join('');

    UI.openModal(
      `${isEdit ? 'Edit' : 'Add'} ${cfg.title}`,
      `<form id="crudForm">${formHtml}</form>`,
      `<button class="btn btn-outline" onclick="UI.closeModal()">Cancel</button>
       <button class="btn btn-primary" id="saveEntityBtn">Save</button>`
    );

    document.getElementById('saveEntityBtn').onclick = () => {
      const form = document.getElementById('crudForm');
      if (!form.reportValidity()) return;

      const record = {};
      cfg.fields.forEach(f => {
        if (f.type === 'daysCheck' || f.type === 'slotsCheck') {
          record[f.name] = Array.from(form.querySelectorAll(`input[name="${f.name}"]:checked`)).map(el => el.value);
        } else if (f.type === 'number') {
          record[f.name] = Number(form.elements[f.name].value);
        } else {
          record[f.name] = form.elements[f.name].value.trim();
        }
      });

      const list = Store.getAll(entity);
      const idVal = record[cfg.idField];
      if (!isEdit && list.some(i => i[cfg.idField] === idVal)) {
        UI.toast(`Duplicate ${cfg.idField}: ${idVal} already exists`, 'error');
        return;
      }

      if (isEdit) {
        const idx = list.findIndex(i => i[cfg.idField] === idVal);
        if (idx !== -1) list[idx] = record;
      } else {
        list.push(record);
      }

      Store.saveAll(entity, list);
      Store.logActivity(`${isEdit ? 'Updated' : 'Added'} ${entity}`, `${idVal}`);
      UI.closeModal();
      UI.toast(`${idVal} saved successfully`, 'success');
      render(container, entity);
    };
  }

  return { render };
})();
