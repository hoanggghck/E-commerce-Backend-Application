const ampqlib = require('amqplib');

const connectStr = process.env.RABBITMQ_URL || 'amqp://localhost'

const receiveNoti = async () => {
    try {
        const connect = await ampqlib.connect(connectStr); //create connect
        const channel = await connect.createChannel(); // create channel
        const exchangeName = 'video' // create exchange
        await channel.assertExchange(exchangeName, 'fanout', {
            durable: false
        })
        // create queue
        const {
            queue
        } = await channel.assertQueue('')
        console.log(`Name Queue:::`, queue);
        await channel.bindQueue(queue, exchangeName, '')
        await channel.consume( queue, msg => {
            console.log(`msg received:::`, msg.content.toString());
            
        }, {
            noAck: true
        })
        
    } catch (error) {
        console.log(error);
        throw error
    }
}

receiveNoti();
