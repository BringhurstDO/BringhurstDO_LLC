export function ComposerSteps({series=false}:{series?:boolean}){
  return <nav className="composerSteps" aria-label="Jump to editing section">
    <a href="#compose"><b>1</b> Compose</a>
    <a href="#customize"><b>2</b> Customize</a>
    <a href="#review"><b>3</b> Review</a>
    <small>{series?"Weekly series":"Single post"}</small>
  </nav>;
}
