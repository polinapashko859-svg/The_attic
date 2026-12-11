'use strict';
const { Model } = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Message extends Model {}

  Message.init({
    fromUser: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: { len: [1, 30] }
    },
    toUser: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: { len: [1, 30] }
    },
    messageText: {
      type: DataTypes.STRING(1000),
      allowNull: false,
      validate: { len: [1, 1000] }
    }
  }, {
    sequelize,
    modelName: 'Message'
  });

  return Message;
};
