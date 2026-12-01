import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { onTestFinished } from 'vitest';

// Each connection owns a separate physical endpoint. A queued reply retains both its generation and port.
export function receiverTransport(current) {
  const endpoints = new Map();
  function connect(receiver) {
    const channel = new MessageChannel();
    endpoints.set(receiver,channel.port1);
    onTestFinished(()=>{channel.port1.close();channel.port2.close();});
    return {port:channel.port1, take:()=>receiveMessageOnPort(channel.port2)};
  }
  function send(receiver,port,message) {
    if (current() !== receiver || endpoints.get(receiver) !== port) return false;
    port.postMessage(message);
    return true;
  }
  return {connect,send};
}
