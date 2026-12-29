export default function ArcGisMapPage() {
  const mapUrl =
    'https://www.arcgis.com/apps/mapviewer/index.html?configurableview=true&webmap=f58b40e18958449987a241cd1abc7e51&theme=light&heading=true&share=true&center=18.686445291323157,44.53647536920737&scale=18055.9548215';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 6rem)', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div>
          <h1 style={{ margin: 0 }}>Mapa zona i blokova – Tuzla</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            Interaktivni ArcGIS pregled svih zona (0, 1, 2) i parkirališta
          </p>
        </div>
        <a
          href={mapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="btn small"
        >
          Otvori u novom tabu
        </a>
      </div>

      <div style={{ flex: 1, width: '100%', overflow: 'hidden', border: '1px solid #e5e7eb', borderRadius: '8px', background: '#fff' }}>
        <iframe
          src={mapUrl}
          title="ArcGIS Mapa parking zona Tuzla"
          style={{ width: '100%', height: '100%', border: 0 }}
          allowFullScreen
          loading="lazy"
        />
      </div>
    </div>
  );
}