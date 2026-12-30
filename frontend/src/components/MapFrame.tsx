export function MapFrame({ uri }: { uri: string }) {
  return <iframe title="Mechanic location" src={uri}
    style={{ width:'100%', height:220, border:0 }} referrerPolicy="no-referrer" />;
}
