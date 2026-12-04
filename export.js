/* export.js — RootRecords data export
 * Exposes window.RRExport.
 *
 * GeoJSON rather than shapefile, deliberately. A shapefile's DBF caps text
 * fields at 254 characters and field names at 10, which would quietly
 * truncate the notes and biographies that are the whole point of these
 * records. An export that silently loses the research is worse than no
 * export. GeoJSON has no such limits and opens directly in ArcGIS Pro,
 * QGIS and everything else worth using.
 *
 * Coordinates are WGS84 longitude-then-latitude, per RFC 7946. No crs
 * member: the spec removed it and assumes 4326.
 *
 * The UUIDs travel with the data on purpose. person_id, father_id and
 * mother_id are what let someone else rebuild the lineage; without them a
 * recipient can only match on name text, which in these counties is the
 * ambiguity the whole app exists to avoid.
 */
(function () {
  'use strict';

  // Every feature carries every key, with null where there is no value.
  // GIS tools infer the attribute schema from the features they read, and
  // a key that appears only on later records can be dropped entirely.
  var FIELDS = [
    'grave_id', 'person_id', 'person_number',
    'person_name', 'maiden_name', 'gender',
    'dob', 'dod',
    'father', 'father_id',
    'mother', 'mother_id',
    'cemetery_name', 'address', 'city', 'county', 'state',
    'notes', 'biography',
    'gps_accuracy', 'created_at'
  ];

  function blank() {
    var o = {};
    FIELDS.forEach(function (f) { o[f] = null; });
    return o;
  }

  function pick(v) {
    return (v === undefined || v === '') ? null : v;
  }

  /**
   * buildGeoJSON(graves, personsById, parseLocation)
   *   -> { geojson, exported, skipped: [name] }
   *
   * graves — the loaded grave list, each with a location
   * personsById — { id: personRow } for the fields that live on persons
   * parseLocation — app.js's parser, passed in rather than duplicated so
   *   the export can never disagree with the map about where a grave is
   *
   * A grave whose location will not parse cannot become a Point. It is
   * skipped and named, not emitted with null geometry: many GIS tools
   * choke on null geometry, and a silently missing record is the failure
   * this project keeps refusing to accept.
   */
  function buildGeoJSON(graves, personsById, parseLocation) {
    var features = [];
    var skipped = [];

    (graves || []).forEach(function (g) {
      var coords = parseLocation(g.location);
      if (!coords || isNaN(coords.lat) || isNaN(coords.lng)) {
        skipped.push(g.person_name || '(unnamed record)');
        return;
      }

      var p = (g.person_id && personsById) ? personsById[g.person_id] : null;
      var props = blank();

      props.grave_id      = pick(g.id);
      props.person_id     = pick(g.person_id);
      props.person_name   = pick(g.person_name);
      props.dob           = pick(g.dob);
      props.dod           = pick(g.dod);
      props.father        = pick(g.father);
      props.mother        = pick(g.mother);
      props.cemetery_name = pick(g.cemetery_name);
      props.address       = pick(g.address);
      props.city          = pick(g.city);
      props.county        = pick(g.county);
      props.state         = pick(g.state);
      // The UI calls this Notes; the column is description.
      props.notes         = pick(g.description);
      props.gps_accuracy  = pick(g.gps_accuracy);
      props.created_at    = pick(g.created_at);

      if (p) {
        props.person_number = pick(p.person_number);
        props.maiden_name   = pick(p.maiden_name);
        props.gender        = pick(p.gender);
        props.father_id     = pick(p.father_id);
        props.mother_id     = pick(p.mother_id);
        props.biography     = pick(p.biography);
      }

      features.push({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [coords.lng, coords.lat] },
        properties: props
      });
    });

    return {
      geojson: {
        type: 'FeatureCollection',
        name: 'rootrecords_graves',
        features: features
      },
      exported: features.length,
      skipped: skipped
    };
  }

  // Hand the browser a file. revokeObjectURL matters on a phone, where the
  // blob would otherwise be held until the tab closes.
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/geo+json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function stamp() {
    var d = new Date();
    return d.getFullYear() + '-' +
           String(d.getMonth() + 1).padStart(2, '0') + '-' +
           String(d.getDate()).padStart(2, '0');
  }

  function describeSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  window.RRExport = {
    FIELDS: FIELDS,
    buildGeoJSON: buildGeoJSON,
    download: download,
    stamp: stamp,
    describeSize: describeSize
  };
})();
