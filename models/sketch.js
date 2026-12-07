'use strict';
const {
  Model
} = require('sequelize');

module.exports = (sequelize, DataTypes) => {
  class Sketch extends Model {
    /**
     * Helper method for defining associations.
     * This method is not a part of Sequelize lifecycle.
     * The `models/index` file will call this method automatically.
     */
    static associate(models) {
      Sketch.belongsTo(models.User, { foreignKey: 'userId', as: 'user' });
      Sketch.hasMany(models.SketchLike, { foreignKey: 'sketchId', as: 'likes' });
    }
  }
  
  Sketch.init({
    title: DataTypes.STRING,
    content: DataTypes.TEXT,
    author: DataTypes.STRING,
    paperType: DataTypes.STRING,
    readingTime: DataTypes.INTEGER,
    imageUrl: DataTypes.STRING,
    inspirationBook: DataTypes.JSONB,
    userId: DataTypes.INTEGER 
  }, {
    sequelize,
    modelName: 'Sketch',
  });
  
  return Sketch; 
};