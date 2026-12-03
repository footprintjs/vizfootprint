/** An unnamed arrow as the default export, its props typed inline: filed under the file's name. */
export default (props: { readonly onWave?: () => void }) => <button type="button" onClick={props.onWave} />;
