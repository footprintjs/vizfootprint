/** An unnamed function as the default export, its props typed inline: filed under the file's name. */
export default function (props: { readonly onNod?: () => void }) {
  return <button type="button" onClick={props.onNod} />;
}
