/**
 * Module 3: CSV Data Upload
 */
const CsvModule = (() => {
  const SCHEMAS = {
    departments: {
      label: 'Departments',
      idField: 'id',
      required: ['id', 'name', 'code'],
      sample: 'id,name,code\nDEPT-IT,Information Technology,IT\nDEPT-AI,Artificial Intelligence,AI'
    },
    faculty: {
      label: 'Faculty',
      idField: 'id',
      required: ['id', 'name', 'department', 'email'],
      sample: 'id,name,department,email\nFAC-201,Dr. Kiran Rao,CSE,kiran@nexus.edu\nFAC-202,Prof. Ananya Das,ECE,ananya@nexus.edu'
    },
    subjects: {
      label: 'Subjects',
      idField: 'code',
      required: ['code', 'name', 'department', 'semester', 'facultyId', 'weeklyHours', 'type'],
      sample: 'code,name,department,semester,facultyId,weeklyHours,type\nCS306,Computer Networks,CSE,3,FAC-102,3,Theory\nCS307L,Networks Lab,CSE,3,FAC-103,2,Lab'
    },
    batches: {
      label: 'Student Batches',
      idField: 'id',
      required: ['id', 'department', 'semester', 'section', 'studentCount'],
      sample: 'id,department,semester,section,studentCount\nBAT-CSE3C,CSE,3,C,52\nBAT-ECE3B,ECE,3,B,48'
    },
    rooms: {
      label: 'Classrooms & Labs',
      idField: 'id',
      required: ['id', 'name', 'type', 'capacity'],
      sample: 'id,name,type,capacity\nRM-105,Lecture Hall 105,Classroom,65\nLAB-203,AI Lab 203,Lab,50'
    }
  };

  let parsedPreview = null;

  function render(container) {
    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div class="card-title">CSV Data Upload</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${Object.entries(SCHEMAS).map(([key, s]) => `
              <button class="btn btn-outline btn-xs" data-template="${key}">⬇ ${s.label} Template</button>
            `).join('')}
          </div>
        </div>
        <div class="card-body">
          <div class="form-grid">
            <div class="form-group">
              <label class="form-label">Target Dataset</label>
              <select class="form-control" id="csvDataset">
                ${Object.entries(SCHEMAS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Select CSV File (.csv)</label>
              <input type="file" class="form-control" id="csvFileInput" accept=".csv,text/csv" />
            </div>
          </div>
          <div id="csvResultArea"></div>
        </div>
      </div>
    `;

    container.querySelectorAll('[data-template]').forEach(btn => {
      btn.onclick = () => {
        const key = btn.dataset.template;
        const blob = new Blob([SCHEMAS[key].sample], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${key}_template.csv`;
        a.click();
        URL.revokeObjectURL(url);
      };
    });

    document.getElementById('csvFileInput').onchange = e => {
      const file = e.target.files[0];
      const dataset = document.getElementById('csvDataset').value;
      if (!file) return;
      if (!file.name.toLowerCase().endsWith('.csv')) {
        UI.toast('Please select a valid .csv file', 'error');
        return;
      }
      const reader = new FileReader();
      reader.onload = ev => processCsv(ev.target.result, dataset);
      reader.readAsText(file);
    };
  }

  function processCsv(text, dataset) {
    const schema = SCHEMAS[dataset];
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const area = document.getElementById('csvResultArea');

    if (lines.length < 2) {
      area.innerHTML = `<div class="alert alert-danger">CSV must contain a header row and at least one data row.</div>`;
      return;
    }

    const headers = lines[0].split(',').map(h => h.trim());
    const missingCols = schema.required.filter(r => !headers.includes(r));
    if (missingCols.length) {
      area.innerHTML = `<div class="alert alert-danger">Missing required columns: <strong>${missingCols.join(', ')}</strong></div>`;
      return;
    }

    const existing = Store.getAll(dataset);
    const existingIds = new Set(existing.map(i => i[schema.idField]));
    const seenIds = new Set();

    const validRows = [];
    const errors = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map(c => c.trim());
      const row = {};
      headers.forEach((h, idx) => { row[h] = cols[idx] ?? ''; });

      const missingVals = schema.required.filter(r => !row[r]);
      if (missingVals.length) {
        errors.push(`Row ${i + 1}: Missing field(s) ${missingVals.join(', ')}`);
        continue;
      }

      const idVal = row[schema.idField];
      if (existingIds.has(idVal) || seenIds.has(idVal)) {
        errors.push(`Row ${i + 1}: Duplicate ${schema.idField} "${idVal}"`);
        continue;
      }
      seenIds.add(idVal);

      if (dataset === 'faculty' || dataset === 'rooms') {
        row.availableDays = Store.DAYS;
        row.availableSlots = Store.DEFAULT_SLOTS;
      }
      if (dataset === 'subjects') row.weeklyHours = Number(row.weeklyHours) || 3;
      if (dataset === 'batches') row.studentCount = Number(row.studentCount) || 40;
      if (dataset === 'rooms') row.capacity = Number(row.capacity) || 50;

      validRows.push(row);
    }

    parsedPreview = { dataset, validRows };

    area.innerHTML = `
      ${errors.length ? `<div class="alert alert-warning"><strong>${errors.length} issue(s) detected:</strong><br/>${errors.map(UI.escapeHtml).join('<br/>')}</div>` : ''}
      ${validRows.length ? `
        <div class="alert alert-success">Ready to import <strong>${validRows.length}</strong> valid ${schema.label} record(s).</div>
        <div class="table-wrap" style="margin-bottom:16px;">
          <table>
            <thead><tr>${schema.required.map(h => `<th>${h}</th>`).join('')}</tr></thead>
            <tbody>
              ${validRows.slice(0, 10).map(r => `<tr>${schema.required.map(h => `<td>${UI.escapeHtml(r[h])}</td>`).join('')}</tr>`).join('')}
            </tbody>
          </table>
        </div>
        <button class="btn btn-success" id="confirmCsvImportBtn">Confirm &amp; Import ${validRows.length} Record(s)</button>
      ` : `<div class="alert alert-danger">No valid rows to import.</div>`}
    `;

    const importBtn = document.getElementById('confirmCsvImportBtn');
    if (importBtn) {
      importBtn.onclick = () => {
        const current = Store.getAll(parsedPreview.dataset);
        Store.saveAll(parsedPreview.dataset, [...current, ...parsedPreview.validRows]);
        Store.logActivity('CSV Import', `Imported ${parsedPreview.validRows.length} ${schema.label} records`);
        UI.toast(`Imported ${parsedPreview.validRows.length} ${schema.label} records`, 'success');
        area.innerHTML = `<div class="alert alert-success">Successfully imported ${parsedPreview.validRows.length} records into ${schema.label}.</div>`;
      };
    }
  }

  return { render };
})();
